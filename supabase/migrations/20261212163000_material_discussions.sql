create table public.discussion_settings (
  id integer primary key check (id = 1),
  mode text not null default 'disabled' check (mode in ('active', 'readonly', 'disabled')),
  default_stage integer not null default 2 check (default_stage between 1 and 6),
  stages integer[] not null default '{1,2,3,4,5,6}' check (stages <@ array[1,2,3,4,5,6]),
  materials uuid[],
  notifications boolean not null default true,
  attachment_kb integer not null default 0 check (attachment_kb between 0 and 160),
  posting_gap integer not null default 8 check (posting_gap between 3 and 120),
  retention_days integer not null default 0 check (retention_days = 0 or retention_days between 7 and 730),
  retention_available boolean not null default false
);
insert into public.discussion_settings (id, default_stage)
values (1, coalesce((select default_stage from public.platform_settings where id = 1), 2));

alter table public.invite_codes add column discussion_stage integer check (discussion_stage between 1 and 6);
create table public.discussion_device_stages (
  device uuid primary key,
  stage integer not null check (stage between 1 and 6)
);

create table public.discussion_threads (
  id uuid primary key default gen_random_uuid(),
  material_id uuid not null references public.materials(id) on delete cascade,
  stage integer not null check (stage between 1 and 6),
  title text not null check (length(btrim(title)) between 1 and 140),
  page integer check (page between 1 and 10000),
  pinned boolean not null default false,
  accepted uuid,
  verified uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index discussion_threads_material on public.discussion_threads (material_id, stage, pinned desc, updated_at desc, id);
create index discussion_threads_activity on public.discussion_threads (updated_at);

create table public.discussion_posts (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.discussion_threads(id) on delete cascade,
  actor uuid,
  author text not null,
  role text not null check (role in ('student', 'teacher', 'chapter_representative', 'admin', 'archive')),
  body text not null check (length(btrim(body)) between 1 and 4000),
  image bytea check (octet_length(image) <= 163840),
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index discussion_posts_thread on public.discussion_posts (thread_id, created_at, id);
create index discussion_posts_actor on public.discussion_posts (actor, created_at desc);

create table public.discussion_reports (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.discussion_posts(id) on delete cascade,
  reporter uuid not null,
  reason text not null check (length(btrim(reason)) between 1 and 300),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  unique (post_id, reporter)
);
create index discussion_reports_queue on public.discussion_reports (created_at desc) where resolved_at is null;
create table public.discussion_mutes (
  actor uuid primary key,
  until_at timestamptz not null
);
create table public.discussion_audit (
  id bigint generated always as identity primary key,
  admin_id uuid not null,
  post_id uuid,
  action text not null,
  created_at timestamptz not null default now()
);

do $$
declare item text;
begin
  foreach item in array array['discussion_settings', 'discussion_device_stages', 'discussion_threads',
    'discussion_posts', 'discussion_reports', 'discussion_mutes', 'discussion_audit'] loop
    execute format('alter table public.%I enable row level security', item);
    execute format('revoke all on public.%I from public, anon, authenticated', item);
  end loop;
end $$;

-- Import the previous lecture Q&A without trusting roles supplied by the old client.
insert into public.discussion_threads (id, material_id, stage, title, pinned, created_at, updated_at)
select c.id, c.material_id, s.stage, left(btrim(regexp_replace(c.body, '[[:space:]]+', ' ', 'g')), 140),
       c.is_pinned_answer, c.created_at, c.created_at
from public.comments c join public.materials m on m.id = c.material_id
join public.subjects s on s.id = m.subject_id
where btrim(regexp_replace(c.body, '[[:space:]]+', ' ', 'g')) <> '';
insert into public.discussion_posts (id, thread_id, author, role, body, created_at)
select c.id, c.id, left(c.author_name, 80), 'archive', left(btrim(c.body), 4000), c.created_at
from public.comments c join public.discussion_threads t on t.id = c.id;
drop policy if exists "Public read comments" on public.comments;
drop policy if exists "Public write comments" on public.comments;

create or replace function public.enghub_redeem_invite(invite_code text, browser_id uuid)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  assigned_stage integer;
begin
  if browser_id is null or invite_code is null or length(invite_code) not between 1 and 64 then
    return false;
  end if;
  update public.invite_codes
    set uses_count = uses_count + 1
    where id = (
      select id from public.invite_codes where upper(code) = upper(btrim(invite_code)) order by id limit 1
    )
      and is_active and uses_count < coalesce(max_uses, 100)
    returning discussion_stage into assigned_stage;
  if not found then return false; end if;
  insert into public.enghub_presence (identity, last_seen)
    values ('browser:' || browser_id::text, now())
    on conflict (identity) do update set last_seen = greatest(public.enghub_presence.last_seen, excluded.last_seen);
  insert into public.discussion_device_stages (device, stage)
    select browser_id, coalesce(assigned_stage, default_stage)
    from public.discussion_settings where id = 1
    on conflict (device) do update set stage = excluded.stage;
  return true;
end $$;

create function public.enghub_discussion_actor(device uuid)
returns table (actor uuid, role text, stage integer, name text)
language sql stable security definer set search_path = ''
as $$
  select id, raw_app_meta_data->>'enghub_role', (raw_app_meta_data->>'enghub_stage')::integer,
         left(coalesce(nullif(raw_app_meta_data->>'enghub_name', ''), 'Eng-Hub'), 80)
  from auth.users
  where id = auth.uid()
    and raw_app_meta_data->>'enghub_role' in ('admin', 'teacher', 'chapter_representative')
    and raw_app_meta_data->>'enghub_stage' ~ '^[1-6]$'
    and raw_app_meta_data->>'enghub_temporary_password' is distinct from 'true'
  union all
  select $1, 'student', coalesce(ds.stage, s.default_stage), '#' || upper(substr(md5($1::text), 1, 6))
  from public.discussion_settings s
  left join public.discussion_device_stages ds on ds.device = $1
  where s.id = 1 and auth.uid() is null and $1 is not null
    and exists (select 1 from public.enghub_presence where identity = 'browser:' || $1::text)
$$;
revoke all on function public.enghub_discussion_actor(uuid) from public, anon, authenticated;

create function public.enghub_discussion(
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
  select s.stage into target_stage from public.materials m join public.subjects s on s.id = m.subject_id
    where m.id = material;
  if operation in ('status', 'list', 'thread', 'image') then
    select * into strict cfg from public.discussion_settings where id = 1;
  else
    select * into strict cfg from public.discussion_settings where id = 1 for share;
  end if;
  if who.actor is null or target_stage is null or cfg.mode = 'disabled'
    or not coalesce(target_stage = any(cfg.stages), false)
    or (cfg.materials is not null and not coalesce(material = any(cfg.materials), false))
    or (who.role <> 'admin' and who.stage <> target_stage) then
    if operation = 'status' then return null; end if;
    raise exception 'discussion_unavailable' using errcode = '42501';
  end if;
  can_moderate := who.role = 'admin' or (
    who.role = 'chapter_representative' and exists (
      select 1 from auth.users where id = who.actor and (raw_app_meta_data->'enghub_permissions') ? 'verify_discussion_answers'
    )
  );

  if operation = 'status' then
    return jsonb_build_object('mode', case when who.role = 'teacher' then 'readonly' else cfg.mode end, 'notifications', cfg.notifications,
      'attachment_kb', cfg.attachment_kb, 'posting_gap', cfg.posting_gap, 'moderator', can_moderate,
      'muted', exists (select 1 from public.discussion_mutes where actor = who.actor and until_at > now()),
      'latest', (select max(t.updated_at) from public.discussion_threads t
        join public.discussion_posts p on p.id = t.id where t.material_id = material and t.stage = target_stage and not p.hidden));
  end if;

  if operation = 'list' then
    select coalesce(jsonb_agg(to_jsonb(result)), '[]') into entries from (
      select t.id, t.title, t.page, t.pinned, t.created_at, t.updated_at, p.author, p.role,
        left(p.body, 210) as preview, t.accepted is not null or t.verified is not null as answered,
        (select count(*) from public.discussion_posts r where r.thread_id = t.id
          and r.id <> t.id and not r.hidden) as replies
      from public.discussion_threads t join public.discussion_posts p on p.id = t.id
      where t.material_id = material and t.stage = target_stage and not p.hidden and (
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
    if (payload->>'page') is not null and not exists (
      select 1 from public.materials where id = material and file_type = 'pdf'
    ) then raise exception 'discussion_invalid_page'; end if;
  else
    select t.* into question from public.discussion_threads t
      join public.discussion_posts root on root.id = t.id
      where t.id = target_thread and t.material_id = material and t.stage = target_stage and not root.hidden;
    if not found then raise exception 'discussion_unavailable' using errcode = '42501'; end if;
  end if;

  if operation = 'thread' then
    select coalesce(jsonb_agg(to_jsonb(result)), '[]') into entries from (
      select p.id, p.author, p.role, p.body, p.created_at, p.image is not null as has_image,
        coalesce(p.actor = who.actor, false) as mine,
        coalesce(p.id = question.accepted, false) as accepted, coalesce(p.id = question.verified, false) as verified
      from public.discussion_posts p where p.thread_id = question.id and not p.hidden
      order by (p.id = question.id) desc, p.created_at, p.id
      limit 31 offset page_offset
    ) result;
    return jsonb_build_object('title', question.title, 'page', question.page, 'pinned', question.pinned,
      'mine', exists (select 1 from public.discussion_posts where id = question.id and actor = who.actor),
      'posts', entries);
  end if;

  if operation in ('image', 'accept', 'verify', 'report') then
    select * into message from public.discussion_posts where id = target_post and thread_id = question.id and not hidden;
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

  if operation in ('create', 'reply') then
    perform pg_advisory_xact_lock(hashtextextended(who.actor::text, 12));
    if exists (select 1 from public.discussion_mutes where actor = who.actor and until_at > now()) then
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
      insert into public.discussion_threads (material_id, stage, title, page)
        values (material, target_stage, btrim(payload->>'title'), (payload->>'page')::integer) returning * into question;
    end if;
    insert into public.discussion_posts (id, thread_id, actor, author, role, body, image)
      values (case when operation = 'create' then question.id else gen_random_uuid() end,
        question.id, who.actor, who.name, who.role, content, picture);
    update public.discussion_threads set updated_at = clock_timestamp() where id = question.id;
    return to_jsonb(question.id);
  end if;

  if operation = 'accept' and message.id <> question.id and exists (
    select 1 from public.discussion_posts where id = question.id and actor = who.actor
  ) then
    update public.discussion_threads set accepted = case when accepted = message.id then null else message.id end where id = question.id;
  elsif operation = 'verify' and can_moderate and message.id <> question.id then
    update public.discussion_threads set verified = case when verified = message.id then null else message.id end where id = question.id;
  elsif operation = 'pin' and can_moderate then
    update public.discussion_threads set pinned = not pinned where id = question.id;
  else
    raise exception 'discussion_unavailable' using errcode = '42501';
  end if;
  return 'true';
end $$;
revoke all on function public.enghub_discussion(text, uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.enghub_discussion(text, uuid, uuid, jsonb) to anon, authenticated;

create function public.enghub_trim_discussions()
returns void language sql security definer set search_path = ''
as $$
  with expired as (
    delete from public.discussion_threads t using public.discussion_settings s
      where s.id = 1 and s.retention_days > 0 and t.updated_at < now() - make_interval(days => s.retention_days)
      returning t.id
  ) delete from public.comments c using expired where c.id = expired.id;
  delete from public.discussion_mutes where until_at <= now();
$$;
revoke all on function public.enghub_trim_discussions() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    execute 'create extension if not exists pg_cron';
    execute $schedule$select cron.schedule('enghub-discussion-retention', '20 2 * * *', 'select public.enghub_trim_discussions();')$schedule$;
    update public.discussion_settings set retention_available = true where id = 1;
  end if;
exception when insufficient_privilege or feature_not_supported or object_not_in_prerequisite_state then
  raise notice 'Automatic discussion retention is unavailable on this database.';
end $$;

create function public.enghub_discussion_admin(operation text, payload jsonb default '{}')
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  administrator uuid;
  cfg public.discussion_settings%rowtype;
  item record;
  reports jsonb;
  audited jsonb;
begin
  select actor into administrator from public.enghub_discussion_actor(null) where role = 'admin';
  if administrator is null then raise exception 'discussion_unavailable' using errcode = '42501'; end if;

  if operation = 'settings' then
    select * into strict cfg from public.discussion_settings where id = 1;
    return to_jsonb(cfg);
  elsif operation = 'save' then
    update public.discussion_settings set
      mode = payload->>'mode',
      default_stage = (payload->>'default_stage')::integer,
      stages = array(select value::integer from jsonb_array_elements_text(payload->'stages')),
      materials = case when jsonb_typeof(payload->'materials') = 'array'
        then array(select value::uuid from jsonb_array_elements_text(payload->'materials')) else null end,
      notifications = (payload->>'notifications')::boolean,
      attachment_kb = (payload->>'attachment_kb')::integer,
      posting_gap = (payload->>'posting_gap')::integer,
      retention_days = case when retention_available then (payload->>'retention_days')::integer else 0 end
    where id = 1;
    insert into public.discussion_audit (admin_id, action) values (administrator, 'save');
    return 'true';
  elsif operation = 'reports' then
    select coalesce(jsonb_agg(to_jsonb(r)), '[]') into reports from (
      select f.id, f.reason, f.created_at, f.resolved_at, t.title, m.title as material, p.author,
        left(p.body, 650) as body, p.hidden, p.actor is not null and p.role = 'student' as can_mute,
        exists (select 1 from public.discussion_mutes where actor = p.actor and until_at > now()) as muted
      from public.discussion_reports f join public.discussion_posts p on p.id = f.post_id
        join public.discussion_threads t on t.id = p.thread_id join public.materials m on m.id = t.material_id
      where f.resolved_at is null or payload->>'resolved' = 'true'
      order by (f.resolved_at is null) desc, f.created_at desc
      limit 61 offset greatest(0, least(coalesce((payload->>'offset')::integer, 0), 10000))
    ) r;
    select coalesce(jsonb_agg(to_jsonb(a)), '[]') into audited from (
      select id, action, created_at from public.discussion_audit order by id desc limit 25
    ) a;
    return jsonb_build_object('reports', reports, 'audit', audited);
  elsif operation = 'purge' then
    select * into strict cfg from public.discussion_settings where id = 1 for update;
    if cfg.mode <> 'disabled' or payload->>'confirm' is distinct from 'PURGE' then
      raise exception 'discussion_unavailable' using errcode = '42501';
    end if;
    delete from public.discussion_threads;
    delete from public.comments;
    delete from public.discussion_mutes;
    delete from public.discussion_audit;
    insert into public.discussion_audit (admin_id, action) values (administrator, 'purge');
    return 'true';
  elsif operation = 'invite_stage' then
    update public.invite_codes set discussion_stage = (payload->>'stage')::integer
      where id = (payload->>'invite')::uuid;
    if not found then raise exception 'discussion_unavailable'; end if;
    insert into public.discussion_audit (admin_id, action) values (administrator, operation);
    return 'true';
  elsif operation in ('resolve', 'reopen', 'hide', 'restore', 'mute', 'unmute') then
    select f.post_id, p.actor, p.role, p.thread_id into item from public.discussion_reports f
      join public.discussion_posts p on p.id = f.post_id where f.id = (payload->>'report')::uuid;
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
    elsif item.actor is null or item.role <> 'student' then
      raise exception 'discussion_unavailable';
    elsif operation = 'mute' then
      insert into public.discussion_mutes (actor, until_at) values (item.actor, now() + interval '24 hours')
        on conflict (actor) do update set until_at = excluded.until_at;
    else
      delete from public.discussion_mutes where actor = item.actor;
    end if;
    insert into public.discussion_audit (admin_id, post_id, action) values (administrator, item.post_id, operation);
    return 'true';
  end if;
  raise exception 'discussion_unavailable';
end $$;
revoke all on function public.enghub_discussion_admin(text, jsonb) from public, anon, authenticated;
grant execute on function public.enghub_discussion_admin(text, jsonb) to authenticated;

create or replace function public.enghub_can_edit_study_guide(target_stage smallint)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from auth.users
    where id = auth.uid() and raw_app_meta_data->>'enghub_temporary_password' is distinct from 'true'
      and (raw_app_meta_data->>'enghub_role' = 'admin' or (
        raw_app_meta_data->>'enghub_role' = 'chapter_representative'
        and raw_app_meta_data->>'enghub_stage' = target_stage::text
        and (raw_app_meta_data->'enghub_permissions') ? 'edit_study_exercises'
      ))
  )
$$;
revoke all on function public.enghub_can_edit_study_guide(smallint) from public, anon, authenticated;
grant execute on function public.enghub_can_edit_study_guide(smallint) to authenticated;

create or replace function public.enghub_valid_study_question(question jsonb)
returns boolean
language sql immutable set search_path = ''
as $$
  select case when jsonb_typeof(question->'choices') = 'array' then coalesce(
    jsonb_typeof(question->'prompt') = 'string'
    and length(btrim(question->>'prompt')) between 1 and 800
    and (jsonb_typeof(question->'answer') = 'null' or (
      jsonb_typeof(question->'answer') = 'number' and question->>'answer' in ('0', '1', '2')
    ))
    and jsonb_array_length(question->'choices') = 3
    and (
      select count(distinct btrim(choice #>> '{}')) = 3
      from jsonb_array_elements(question->'choices') as options(choice)
      where jsonb_typeof(choice) = 'string' and length(btrim(choice #>> '{}')) between 1 and 240
    ), false) else false end
$$;
