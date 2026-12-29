create function public.enghub_invite_health() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if (public.enghub_can_manage_planning() and public.enghub_session_allowed()) is not true then raise exception 'denied';end if;
 return (select jsonb_build_object(
 'failed',coalesce(sum(failures),0),
 'blocked',coalesce(sum(blocked),0),
 'peak',coalesce(max(failures),0)
 ) from enghub_login.windows where device_scope=false and expires>now()-interval '24 hours');
end $$;
revoke all on function public.enghub_invite_health() from public,anon,authenticated;
grant execute on function public.enghub_invite_health() to authenticated;
notify pgrst,'reload schema';
