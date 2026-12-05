create or replace function public.enghub_can_manage_notices(required_permission text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from auth.users
    where id = auth.uid()
      and (
        raw_app_meta_data->>'enghub_role' = 'admin'
        or (
          raw_app_meta_data->>'enghub_role' in ('chapter_representative', 'teacher')
          and raw_app_meta_data->>'enghub_temporary_password' is distinct from 'true'
          and (raw_app_meta_data->'enghub_permissions') ? required_permission
        )
      )
  );
$$;
revoke all on function public.enghub_can_manage_notices(text) from public;
grant execute on function public.enghub_can_manage_notices(text) to authenticated;

drop policy if exists "Public write announcements" on public.announcements;
create policy "Publish announcements" on public.announcements for insert to authenticated
  with check (public.enghub_can_manage_notices('publish_announcements'));
create policy "Update announcements" on public.announcements for update to authenticated
  using (public.enghub_can_manage_notices('manage_announcements'))
  with check (public.enghub_can_manage_notices('manage_announcements'));
create policy "Delete announcements" on public.announcements for delete to authenticated
  using (public.enghub_can_manage_notices('manage_announcements'));

create or replace function public.enghub_resend_notice(previous_id uuid, replacement_id uuid, sent_at timestamptz)
returns void language plpgsql set search_path = ''
as $$
declare
  previous public.announcements%rowtype;
begin
  delete from public.announcements where id = previous_id returning * into strict previous;
  insert into public.announcements (id, title, body, priority, stage, is_pinned, created_by, created_at)
    values (replacement_id, previous.title, previous.body, previous.priority, previous.stage, previous.is_pinned, previous.created_by, sent_at);
end;
$$;
revoke all on function public.enghub_resend_notice(uuid, uuid, timestamptz) from public;
grant execute on function public.enghub_resend_notice(uuid, uuid, timestamptz) to authenticated;

create table public.enghub_presence (
  identity text primary key,
  last_seen timestamptz not null
);
alter table public.enghub_presence enable row level security;
revoke all on public.enghub_presence from anon, authenticated;
create index enghub_presence_last_seen_idx on public.enghub_presence (last_seen);

create or replace function public.enghub_presence_tick(browser_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  visitor text;
  viewer_role text;
begin
  select raw_app_meta_data->>'enghub_role' into viewer_role from auth.users where id = auth.uid();
  if viewer_role in ('admin', 'chapter_representative', 'teacher') then
    visitor := 'account:' || auth.uid()::text;
  elsif viewer_role = 'student' and browser_id is not null then
    visitor := 'browser:' || browser_id::text;
  else
    raise exception 'Visitor identity is required';
  end if;
  insert into public.enghub_presence (identity, last_seen)
    values (visitor, now())
    on conflict (identity) do update set last_seen = greatest(public.enghub_presence.last_seen, excluded.last_seen);
  return jsonb_build_object(
    'online', (
      select count(*) from public.enghub_presence
      where last_seen >= now() - interval '90 seconds'
        and (identity like 'browser:%' or exists (
          select 1 from auth.users where 'account:' || id::text = identity
            and raw_app_meta_data->>'enghub_role' in ('admin', 'chapter_representative', 'teacher')
        ))
    ),
    'total', (
      (select count(*) from public.enghub_presence where identity like 'browser:%') +
      (select count(*) from auth.users where raw_app_meta_data->>'enghub_role'
        in ('admin', 'chapter_representative', 'teacher'))
    )
  );
end;
$$;
revoke all on function public.enghub_presence_tick(uuid) from public;
grant execute on function public.enghub_presence_tick(uuid) to authenticated;
