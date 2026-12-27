create or replace function public.enghub_check_api_session() returns void
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is not null and (
    not public.enghub_session_allowed() or not exists (
      select from auth.sessions s join auth.users u on u.id=s.user_id
      where u.id=auth.uid() and s.id::text=auth.jwt()->>'session_id'
      and (s.not_after is null or s.not_after>now())
      and u.raw_app_meta_data->>'enghub_role' in ('admin','chapter_representative','teacher')
      and u.raw_app_meta_data->>'enghub_temporary_password' is distinct from 'true'
    )) then raise insufficient_privilege using message='Active verified platform session required';
 end if;
end $$;
create or replace function public.enghub_staff_reset_sessions(target uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from auth.users u where u.id=target and u.raw_app_meta_data->>'enghub_role' in ('teacher','chapter_representative')
 and u.raw_app_meta_data->>'enghub_temporary_password'='true') then raise insufficient_privilege; end if;
 delete from auth.sessions where user_id=target;
end $$;
revoke all on function public.enghub_staff_reset_sessions(uuid) from public,anon,authenticated;
grant execute on function public.enghub_staff_reset_sessions(uuid) to service_role;
do $$ begin
 if has_function_privilege('authenticated','public.enghub_staff_reset_sessions(uuid)','execute')
 or not has_function_privilege('anon','public.enghub_check_api_session()','execute') then raise exception 'invalid session guard grants';end if;
end $$;
notify pgrst,'reload schema';
