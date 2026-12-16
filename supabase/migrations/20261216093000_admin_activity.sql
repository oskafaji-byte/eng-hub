begin;
create table if not exists public.enghub_admin_activity (
  entry bigint generated always as identity primary key,
  happened_at timestamptz not null default now(),
  actor uuid,
  area text not null,
  action text not null,
  record_id text
);
alter table public.enghub_admin_activity enable row level security;
revoke all on public.enghub_admin_activity from public,anon,authenticated;
grant select on public.enghub_admin_activity to authenticated;
drop policy if exists admin_read_activity on public.enghub_admin_activity;
create policy admin_read_activity on public.enghub_admin_activity for select to authenticated
  using ((select public.enghub_can_manage_planning()));
create or replace function public.enghub_record_admin_activity() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  item jsonb;
begin
  if tg_op='DELETE' then item:=to_jsonb(old); else item:=to_jsonb(new); end if;
  insert into public.enghub_admin_activity(actor,area,action,record_id)
  values(auth.uid(),tg_table_name,tg_op,left(item->>'id',64));
  return null;
end;
$$;
revoke all on function public.enghub_record_admin_activity() from public,anon,authenticated;
do $$
declare area text;
begin
  foreach area in array array['announcements','discussion_mutes','discussion_settings','invite_codes','materials','platform_settings','profiles','room_layouts','room_seats','study_guides','subjects','weekly_classes'] loop
    execute format('drop trigger if exists enghub_log_change on public.%I',area);
    execute format('create trigger enghub_log_change after insert or update or delete on public.%I for each row execute function public.enghub_record_admin_activity()',area);
  end loop;
end;
$$;
commit;
