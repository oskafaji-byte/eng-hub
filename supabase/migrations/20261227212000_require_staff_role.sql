-- Check only new Auth identities. Invited students do not insert into auth.users.
-- Deferred so server-provided app_metadata can be finalized during provisioning.
set local lock_timeout='3s';
create function public.enghub_require_staff_role() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if exists (
    select 1 from auth.users u where u.id=new.id and
    coalesce(u.raw_app_meta_data->>'enghub_role','') not in ('admin','teacher','chapter_representative')
  ) then
    raise exception 'Staff provisioning required' using errcode='23514';
  end if;
  return null;
end $$;
revoke all on function public.enghub_require_staff_role() from public,anon,authenticated;
create constraint trigger enghub_require_staff_role after insert on auth.users
deferrable initially deferred for each row execute function public.enghub_require_staff_role();
