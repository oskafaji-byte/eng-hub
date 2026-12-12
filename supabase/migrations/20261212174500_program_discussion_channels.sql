-- General and stage channels share the existing discussion data model and RPCs.
alter table public.discussion_settings drop constraint discussion_settings_id_check;
alter table public.discussion_settings add constraint discussion_settings_id_check check (id in (1, 2));
alter table public.discussion_settings
  add column general_channel boolean not null default true,
  add column stage_channel boolean not null default true;
insert into public.discussion_settings (id, default_stage, retention_available)
select 2, default_stage, retention_available from public.discussion_settings where id = 1;

alter table public.discussion_threads alter column material_id drop not null;
alter table public.discussion_threads drop constraint discussion_threads_stage_check;
alter table public.discussion_threads add constraint discussion_threads_stage_check
  check (stage between 1 and 6 or (stage = 0 and material_id is null));
alter table public.discussion_threads add column reference_id uuid references public.materials(id) on delete set null;
alter table public.discussion_threads add column locked boolean not null default false;
create index discussion_threads_reference on public.discussion_threads (reference_id) where reference_id is not null;
alter table public.discussion_posts
  add column edited_at timestamptz,
  add column reply_to uuid references public.discussion_posts(id) on delete set null;
create index discussion_posts_reply_to on public.discussion_posts (reply_to) where reply_to is not null;

alter table public.study_guides alter column retry drop not null;
alter table public.study_guides drop constraint study_guides_retry_check;
alter table public.study_guides add constraint study_guides_retry_check
  check (retry is null or public.enghub_valid_study_question(retry));

alter table public.discussion_mutes add column scope integer not null default 1 check (scope in (1, 2));
alter table public.discussion_mutes add column blocked boolean not null default false;
alter table public.discussion_mutes drop constraint discussion_mutes_pkey;
alter table public.discussion_mutes add primary key (scope, actor);
alter table public.discussion_audit add column scope integer not null default 1 check (scope in (1, 2));

create table public.discussion_reactions (
  post_id uuid not null references public.discussion_posts(id) on delete cascade,
  actor uuid not null,
  emoji text not null check (emoji in ('👍', '🙏', '✅', '💡', '❓')),
  primary key (post_id, actor)
);
alter table public.discussion_reactions enable row level security;
revoke all on public.discussion_reactions from public, anon, authenticated;

create function public.enghub_discussion_channels(device uuid default null)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  viewer record;
  cfg public.discussion_settings%rowtype;
begin
  select * into viewer from public.enghub_discussion_actor(device);
  select * into strict cfg from public.discussion_settings where id = 2;
  if viewer.actor is null or cfg.mode = 'disabled' then return null; end if;
  if exists (select 1 from public.discussion_mutes where scope = 2 and actor = viewer.actor and blocked and until_at > now()) then return null; end if;
  if viewer.role <> 'admin' and not coalesce(viewer.stage = any(cfg.stages), false) then return null; end if;
  return jsonb_build_object(
    'general', cfg.general_channel,
    'stages', case when not cfg.stage_channel then '{}'::integer[] when viewer.role = 'admin' then cfg.stages else array[viewer.stage] end,
    'own_stage', viewer.stage, 'notifications', cfg.notifications,
    'activity', (
      select coalesce(jsonb_object_agg(activity.stage, activity.latest), '{}') from (
        select t.stage, max(t.updated_at) as latest
        from public.discussion_threads t join public.discussion_posts p on p.id = t.id
        where t.material_id is null and not p.hidden and (
          (t.stage = 0 and cfg.general_channel) or (
            cfg.stage_channel and t.stage = any(cfg.stages) and (viewer.role = 'admin' or t.stage = viewer.stage)
          )
        )
        group by t.stage
      ) activity
    ),
    'moderator', viewer.role = 'chapter_representative' and cfg.stage_channel and exists (
      select 1 from auth.users where id = viewer.actor and (raw_app_meta_data->'enghub_permissions') ? 'moderate_stage_discussions'
    )
  );
end $$;
revoke all on function public.enghub_discussion_channels(uuid) from public, anon, authenticated;
grant execute on function public.enghub_discussion_channels(uuid) to anon, authenticated;

create or replace function public.enghub_discussion(
  operation text, material uuid, device uuid default null, payload jsonb default '{}'
)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  who record;
  cfg public.discussion_settings%rowtype;
  question public.discussion_threads%rowtype;
  message public.discussion_posts%rowtype;
  target_stage integer;
  area integer := case when material is null then 2 else 1 end;
  reference_material uuid := (payload->>'reference')::uuid;
  requested_emoji text := payload->>'emoji';
  reply_to_post uuid := (payload->>'reply_to')::uuid;
  can_moderate boolean;
  target_thread uuid := (payload->>'thread')::uuid;
  target_post uuid := (payload->>'post')::uuid;
  query text := left(coalesce(payload->>'query', ''), 130);
  page_offset integer := greatest(0, least(coalesce((payload->>'offset')::integer, 0), 10000));
  content text := btrim(payload->>'body');
  picture bytea;
  entries jsonb;
begin
  select * into who from public.enghub_discussion_actor(device);
  if area = 2 then
    target_stage := (payload->>'stage')::integer;
  else
    select s.stage into target_stage from public.materials m join public.subjects s on s.id = m.subject_id
      where m.id = material;
  end if;
  if operation in ('status', 'list', 'thread', 'image') then
    select * into strict cfg from public.discussion_settings where id = area;
  else
    select * into strict cfg from public.discussion_settings where id = area for share;
  end if;
  if who.actor is null or target_stage is null or cfg.mode = 'disabled'
    or (area = 1 and cfg.materials is not null and not coalesce(material = any(cfg.materials), false))
    or (area = 2 and ((target_stage = 0 and not cfg.general_channel) or (target_stage <> 0 and not cfg.stage_channel)))
    or (target_stage <> 0 and not coalesce(target_stage = any(cfg.stages), false))
    or exists (select 1 from public.discussion_mutes where scope = area and actor = who.actor and blocked and until_at > now())
    or (who.role <> 'admin' and (
      (target_stage = 0 and not coalesce(who.stage = any(cfg.stages), false))
      or (target_stage <> 0 and who.stage <> target_stage)
    )) then
    if operation = 'status' then return null; end if;
    raise exception 'discussion_unavailable' using errcode = '42501';
  end if;
  can_moderate := who.role = 'admin' or (
    who.role = 'chapter_representative' and target_stage <> 0 and exists (
      select 1 from auth.users where id = who.actor and (raw_app_meta_data->'enghub_permissions') ? 'moderate_stage_discussions'
    )
  );

  if operation = 'status' then
    return jsonb_build_object('mode', case when who.role = 'teacher' then 'readonly' else cfg.mode end, 'notifications', cfg.notifications,
      'attachment_kb', cfg.attachment_kb, 'posting_gap', cfg.posting_gap, 'moderator', can_moderate,
      'muted', exists (select 1 from public.discussion_mutes where scope = area and actor = who.actor and until_at > now()),
      'latest', (select max(t.updated_at) from public.discussion_threads t
        join public.discussion_posts p on p.id = t.id where t.material_id is not distinct from material and t.stage = target_stage and not p.hidden));
  end if;

  if operation = 'list' then
    select coalesce(jsonb_agg(to_jsonb(result)), '[]') into entries from (
      select t.id, t.title, t.page, t.pinned, t.locked, t.created_at, t.updated_at, p.author, p.role,
        left(p.body, 210) as preview, t.accepted is not null as answered,
        (select count(*) from public.discussion_posts r where r.thread_id = t.id
          and r.id <> t.id and not r.hidden) as replies
      from public.discussion_threads t join public.discussion_posts p on p.id = t.id
      where t.material_id is not distinct from material and t.stage = target_stage and not p.hidden and (
        query = '' or strpos(lower(t.title), lower(query)) > 0 or exists (
          select 1 from public.discussion_posts r where r.thread_id = t.id and not r.hidden
            and strpos(lower(r.body), lower(query)) > 0
        )
      )
      order by t.pinned desc, t.updated_at desc, t.id
      limit 21 offset page_offset
    ) result;
    return entries;
  end if;

  if operation = 'create' then
    if reference_material is not null and (
      area <> 2 or not exists (
        select 1 from public.materials m join public.subjects s on s.id = m.subject_id
        where m.id = reference_material and s.stage = case when target_stage = 0 then who.stage else target_stage end
      )
    ) then raise exception 'discussion_unavailable' using errcode = '42501'; end if;
    if (payload->>'page') is not null and not exists (
      select 1 from public.materials where id = material and file_type = 'pdf'
    ) then raise exception 'discussion_invalid_page'; end if;
  else
    select t.* into question from public.discussion_threads t
      join public.discussion_posts root on root.id = t.id
      where t.id = target_thread and t.material_id is not distinct from material and t.stage = target_stage and not root.hidden;
    if not found then raise exception 'discussion_unavailable' using errcode = '42501'; end if;
  end if;

  if operation = 'thread' then
    select coalesce(jsonb_agg(to_jsonb(result)), '[]') into entries from (
      select p.id, p.author, p.role, p.body, p.created_at, p.edited_at, p.image is not null as has_image,
        case when parent.id is not null then jsonb_build_object(
          'id', parent.id, 'author', parent.author, 'body', left(parent.body, 150)
        ) end as reply_to,
        coalesce(p.actor = who.actor, false) as mine,
        coalesce(p.id = question.accepted, false) as accepted, coalesce(p.id = question.verified, false) as verified,
        (
          select coalesce(jsonb_agg(to_jsonb(reaction)), '[]') from (
            select r.emoji, count(*) as count, bool_or(r.actor = who.actor) as mine
            from public.discussion_reactions r where r.post_id = p.id group by r.emoji
          ) reaction
        ) as reactions
      from public.discussion_posts p left join public.discussion_posts parent
        on parent.id = p.reply_to and parent.thread_id = p.thread_id and not parent.hidden
      where p.thread_id = question.id and not p.hidden
      order by (p.id = question.id) desc, p.created_at, p.id
      limit 31 offset page_offset
    ) result;
    return jsonb_build_object('title', question.title, 'page', question.page, 'pinned', question.pinned, 'locked', question.locked,
      'reference', (select jsonb_build_object('id', id, 'title', title) from public.materials where id = question.reference_id),
      'mine', exists (select 1 from public.discussion_posts where id = question.id and actor = who.actor),
      'posts', entries);
  end if;

  if operation in ('image', 'accept', 'report', 'react', 'edit') then
    if operation in ('accept', 'edit') then
      select * into message from public.discussion_posts
        where id = target_post and thread_id = question.id and not hidden for update;
    else
      select * into message from public.discussion_posts where id = target_post and thread_id = question.id and not hidden;
    end if;
    if not found then raise exception 'discussion_unavailable' using errcode = '42501'; end if;
    if operation = 'image' then return to_jsonb(replace(encode(message.image, 'base64'), E'\n', '')); end if;
    if operation = 'report' then
      if message.actor = who.actor then raise exception 'discussion_unavailable' using errcode = '42501'; end if;
      perform pg_advisory_xact_lock(hashtextextended(who.actor::text, 11));
      if (select count(*) from public.discussion_reports
        where reporter = who.actor and created_at > now() - interval '1 hour') >= 10 then
        raise exception 'discussion_slow_down';
      end if;
      insert into public.discussion_reports (post_id, reporter, reason)
      values (message.id, who.actor, btrim(payload->>'reason')) on conflict (post_id, reporter) do nothing;
      return 'true';
    end if;
  end if;

  if cfg.mode <> 'active' then raise exception 'discussion_readonly' using errcode = '42501'; end if;
  if who.role = 'teacher' then raise exception 'discussion_unavailable' using errcode = '42501'; end if;
  if question.locked and operation in ('reply', 'edit', 'react', 'accept') then
    raise exception 'discussion_locked' using errcode = '42501';
  end if;

  if operation = 'react' then
    if requested_emoji is null or requested_emoji not in ('👍', '🙏', '✅', '💡', '❓') then
      raise exception 'discussion_unavailable' using errcode = '42501';
    end if;
    if exists (select 1 from public.discussion_mutes where scope = area and actor = who.actor and until_at > now()) then
      raise exception 'discussion_muted' using errcode = '42501';
    end if;
    perform pg_advisory_xact_lock(hashtextextended(who.actor::text || message.id::text, 14));
    delete from public.discussion_reactions where post_id = message.id and actor = who.actor and emoji = requested_emoji;
    if not found then
      insert into public.discussion_reactions (post_id, actor, emoji) values (message.id, who.actor, requested_emoji)
        on conflict (post_id, actor) do update set emoji = excluded.emoji;
    end if;
    return 'true';
  end if;

  if operation = 'edit' and message.id <> question.id and message.actor = who.actor then
    if exists (select 1 from public.discussion_mutes where scope = area and actor = who.actor and until_at > now()) then
      raise exception 'discussion_muted' using errcode = '42501';
    end if;
    if content is not distinct from message.body then return 'true'; end if;
    update public.discussion_posts set body = content, edited_at = clock_timestamp() where id = message.id;
    update public.discussion_threads set
      accepted = case when accepted = message.id then null else accepted end,
      verified = case when verified = message.id then null else verified end,
      updated_at = clock_timestamp()
    where id = question.id;
    return 'true';
  end if;

  if operation in ('create', 'reply') then
    perform pg_advisory_xact_lock(hashtextextended(who.actor::text, 12));
    if exists (select 1 from public.discussion_mutes where scope = area and actor = who.actor and until_at > now()) then
      raise exception 'discussion_muted' using errcode = '42501';
    end if;
    if exists (select 1 from public.discussion_posts where actor = who.actor
      and created_at > now() - make_interval(secs => cfg.posting_gap)) then
      raise exception 'discussion_slow_down';
    end if;
    if (payload->>'image') is not null then
      if cfg.attachment_kb = 0 or length(payload->>'image') > 4 * ceil(cfg.attachment_kb * 1024.0 / 3) then
        raise exception 'discussion_image_limit';
      end if;
      picture := decode(payload->>'image', 'base64');
      if octet_length(picture) > cfg.attachment_kb * 1024
        or substring(picture from 1 for 3) <> decode('ffd8ff', 'hex') then raise exception 'discussion_image_limit'; end if;
    end if;
    if operation = 'create' then
      insert into public.discussion_threads (material_id, stage, title, page, reference_id)
        values (material, target_stage, btrim(payload->>'title'), (payload->>'page')::integer, reference_material) returning * into question;
    end if;
    if reply_to_post is not null and (operation <> 'reply' or not exists (
      select 1 from public.discussion_posts where id = reply_to_post and thread_id = question.id and not hidden
    )) then raise exception 'discussion_unavailable' using errcode = '42501'; end if;
    insert into public.discussion_posts (id, thread_id, actor, author, role, body, image, reply_to)
      values (case when operation = 'create' then question.id else gen_random_uuid() end,
        question.id, who.actor, who.name, who.role, content, picture, reply_to_post);
    update public.discussion_threads set updated_at = clock_timestamp() where id = question.id;
    return to_jsonb(question.id);
  end if;

  if operation = 'accept' and message.id <> question.id and exists (
    select 1 from public.discussion_posts where id = question.id and actor = who.actor
  ) then
    update public.discussion_threads set accepted = case when accepted = message.id then null else message.id end where id = question.id;
  elsif operation = 'pin' and can_moderate then
    update public.discussion_threads set pinned = not pinned where id = question.id;
  else
    raise exception 'discussion_unavailable' using errcode = '42501';
  end if;
  return 'true';
end $$;
revoke all on function public.enghub_discussion(text, uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.enghub_discussion(text, uuid, uuid, jsonb) to anon, authenticated;

create or replace function public.enghub_trim_discussions()
returns void language sql security definer set search_path = ''
as $$
  with expired as (
    delete from public.discussion_threads t using public.discussion_settings s
      where s.id = case when t.material_id is null then 2 else 1 end and s.retention_days > 0 and t.updated_at < now() - make_interval(days => s.retention_days)
      returning t.id
  ) delete from public.comments c using expired where c.id = expired.id;
  delete from public.discussion_mutes where until_at <= now();
$$;
revoke all on function public.enghub_trim_discussions() from public, anon, authenticated;

create or replace function public.enghub_discussion_admin(operation text, payload jsonb default '{}')
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  administrator uuid;
  reviewer record;
  area integer := case when payload->>'scope' = 'channels' then 2 else 1 end;
  assigned_stage integer;
  cfg public.discussion_settings%rowtype;
  item record;
  reports jsonb;
  audited jsonb;
begin
  select * into reviewer from public.enghub_discussion_actor(null);
  administrator := reviewer.actor;
  if administrator is null then raise exception 'discussion_unavailable' using errcode = '42501'; end if;
  if reviewer.role <> 'admin' then
    if reviewer.role <> 'chapter_representative' or operation not in ('reports','resolve','reopen','hide','restore','lock','unlock')
      or not exists (
        select 1 from auth.users where id = reviewer.actor and (raw_app_meta_data->'enghub_permissions') ? 'moderate_stage_discussions'
      ) then
      raise exception 'discussion_unavailable' using errcode = '42501';
    end if;
    assigned_stage := reviewer.stage;
  end if;

  if operation = 'settings' then
    select * into strict cfg from public.discussion_settings where id = area;
    return to_jsonb(cfg);
  elsif operation = 'save' then
    update public.discussion_settings set
      mode = payload->>'mode',
            default_stage = case when area = 1 then (payload->>'default_stage')::integer else default_stage end,
      general_channel = coalesce((payload->>'general_channel')::boolean, general_channel),
      stage_channel = coalesce((payload->>'stage_channel')::boolean, stage_channel),
      stages = array(select value::integer from jsonb_array_elements_text(payload->'stages')),
      materials = case when jsonb_typeof(payload->'materials') = 'array'
        then array(select value::uuid from jsonb_array_elements_text(payload->'materials')) else null end,
      notifications = (payload->>'notifications')::boolean,
      attachment_kb = (payload->>'attachment_kb')::integer,
      posting_gap = (payload->>'posting_gap')::integer,
      retention_days = case when retention_available then (payload->>'retention_days')::integer else 0 end
    where id = area;
    insert into public.discussion_audit (admin_id, action, scope) values (administrator, 'save', area);
    return 'true';
  elsif operation = 'reports' then
    select coalesce(jsonb_agg(to_jsonb(r)), '[]') into reports from (
      select f.id, f.reason, f.created_at, f.resolved_at, t.title, m.title as material, t.stage, p.author,
        left(p.body, 650) as body, p.hidden, t.locked, assigned_stage is null and p.actor is not null and p.role = 'student' as can_mute,
        exists (select 1 from public.discussion_mutes where scope = area and actor = p.actor and blocked and until_at > now()) as blocked,
        exists (select 1 from public.discussion_mutes where scope = area and actor = p.actor and until_at > now()) as muted
      from public.discussion_reports f join public.discussion_posts p on p.id = f.post_id
        join public.discussion_threads t on t.id = p.thread_id left join public.materials m on m.id = t.material_id
      where ((t.material_id is null) = (area = 2)) and (assigned_stage is null or t.stage = assigned_stage)
        and (f.resolved_at is null or payload->>'resolved' = 'true')
      order by (f.resolved_at is null) desc, f.created_at desc
      limit 61 offset greatest(0, least(coalesce((payload->>'offset')::integer, 0), 10000))
    ) r;
    select coalesce(jsonb_agg(to_jsonb(a)), '[]') into audited from (
      select id, action, created_at from public.discussion_audit where scope = area and assigned_stage is null order by id desc limit 25
    ) a;
    return jsonb_build_object('reports', reports, 'audit', audited);
  elsif operation = 'purge' then
    select * into strict cfg from public.discussion_settings where id = area for update;
    if cfg.mode <> 'disabled' or payload->>'confirm' is distinct from 'PURGE' then
      raise exception 'discussion_unavailable' using errcode = '42501';
    end if;
    delete from public.discussion_threads where (material_id is null) = (area = 2);
    if area = 1 then delete from public.comments; end if;
    delete from public.discussion_mutes where scope = area;
    delete from public.discussion_audit where scope = area;
    insert into public.discussion_audit (admin_id, action, scope) values (administrator, 'purge', area);
    return 'true';
  elsif operation = 'invite_stage' and area = 1 then
    update public.invite_codes set discussion_stage = (payload->>'stage')::integer
      where id = (payload->>'invite')::uuid;
    if not found then raise exception 'discussion_unavailable'; end if;
    insert into public.discussion_audit (admin_id, action) values (administrator, operation);
    return 'true';
  elsif operation in ('resolve', 'reopen', 'hide', 'restore', 'mute', 'unmute', 'block', 'lock', 'unlock') then
    select f.post_id, p.actor, p.role, p.thread_id into item from public.discussion_reports f
      join public.discussion_posts p on p.id = f.post_id join public.discussion_threads t on t.id = p.thread_id
      where f.id = (payload->>'report')::uuid and (t.material_id is null) = (area = 2)
        and (assigned_stage is null or t.stage = assigned_stage);
    if not found then raise exception 'discussion_unavailable'; end if;
    if operation in ('resolve', 'reopen') then
      update public.discussion_reports set resolved_at = case when operation = 'resolve' then now() else null end
        where id = (payload->>'report')::uuid;
    elsif operation = 'hide' then
      update public.discussion_posts set hidden = true where id = item.post_id;
      update public.discussion_threads set
        accepted = case when accepted = item.post_id then null else accepted end,
        verified = case when verified = item.post_id then null else verified end where id = item.thread_id;
    elsif operation = 'restore' then
      update public.discussion_posts set hidden = false where id = item.post_id;
    elsif operation in ('lock', 'unlock') then
      update public.discussion_threads set locked = (operation = 'lock'), updated_at = clock_timestamp() where id = item.thread_id;
    elsif assigned_stage is not null or item.actor is null or item.role <> 'student' then
      raise exception 'discussion_unavailable';
    elsif operation in ('mute', 'block') then
      insert into public.discussion_mutes (scope, actor, until_at, blocked)
        values (area, item.actor, case when operation = 'block' then 'infinity'::timestamptz else now() + interval '24 hours' end, operation = 'block')
        on conflict (scope, actor) do update set until_at = excluded.until_at, blocked = excluded.blocked;
    else
      delete from public.discussion_mutes where scope = area and actor = item.actor;
    end if;
    insert into public.discussion_audit (admin_id, post_id, action, scope) values (administrator, item.post_id, operation, area);
    return 'true';
  end if;
  raise exception 'discussion_unavailable';
end $$;
revoke all on function public.enghub_discussion_admin(text, jsonb) from public, anon, authenticated;
grant execute on function public.enghub_discussion_admin(text, jsonb) to authenticated;
