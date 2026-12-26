-- Additive stage policies. Shared layouts and global settings remain admin-only.
create function public.enghub_planning_staff(target_stage integer, target_period text, capability text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from (select raw_app_meta_data as m from auth.users
      where id = auth.uid() and (banned_until is null or banned_until <= now())) actor
    where public.enghub_session_allowed() and target_stage between 1 and 6
    and target_period in ('morning','evening')
    and capability in ('manage_schedule','manage_seats')
    and m->>'enghub_stage' = target_stage::text
    and m->>'enghub_temporary_password' is distinct from 'true'
    and jsonb_typeof(m->'enghub_permissions') = 'array'
    and (m->'enghub_permissions') ? capability
    and (m->>'enghub_role' = 'teacher' or
      (m->>'enghub_role' = 'chapter_representative'
        and coalesce(m->>'enghub_period','morning') = target_period))
  )
$$;
revoke all on function public.enghub_planning_staff(integer,text,text) from public, anon;
grant execute on function public.enghub_planning_staff(integer,text,text) to authenticated;
create policy weekly_classes_assigned_staff on public.weekly_classes
  for all to authenticated using (public.enghub_planning_staff(stage, 'morning', 'manage_schedule'))
  with check (public.enghub_planning_staff(stage, 'morning', 'manage_schedule'));
create policy room_seats_assigned_staff on public.room_seats
  for all to authenticated using (public.enghub_planning_staff(stage, 'morning', 'manage_seats'))
  with check (public.enghub_planning_staff(stage, 'morning', 'manage_seats'));
create policy weekly_classes_assigned_staff on public.eve_weekly_classes
  for all to authenticated using (public.enghub_planning_staff(stage, 'evening', 'manage_schedule'))
  with check (public.enghub_planning_staff(stage, 'evening', 'manage_schedule'));
create policy room_seats_assigned_staff on public.eve_room_seats
  for all to authenticated using (public.enghub_planning_staff(stage, 'evening', 'manage_seats'))
  with check (public.enghub_planning_staff(stage, 'evening', 'manage_seats'));

-- One-time grant to existing staff only. Later saves use the selected boxes.
update auth.users
set raw_app_meta_data = jsonb_set(raw_app_meta_data,'{enghub_permissions}',
  (coalesce(raw_app_meta_data->'enghub_permissions','[]'::jsonb) - 'manage_schedule' - 'manage_seats')
  || '["manage_schedule","manage_seats"]'::jsonb)
where raw_app_meta_data->>'enghub_role' in ('teacher','chapter_representative')
  and deleted_at is null;
