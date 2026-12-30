create or replace function public.enghub_security_status()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if (public.enghub_can_manage_planning() and public.enghub_session_allowed()) is not true then raise exception 'denied'; end if;
  return jsonb_build_object(
    'checked',now(),
    'privateTopics',not exists(select from storage.buckets where id='topic-files' and public),
    'fileGuards',(select count(*)=3 from pg_catalog.pg_policies where schemaname='storage' and tablename='objects'
      and policyname in ('emergency_insert','emergency_update','emergency_delete') and permissive='RESTRICTIVE'),
    'sessionSurges',(select count(*) from (
      select s.user_id from auth.sessions s join auth.users u on u.id=s.user_id
      where s.created_at>now()-interval '15 minutes' and u.raw_app_meta_data->>'enghub_role' in ('admin','teacher','chapter_representative')
      and exists(select from auth.refresh_tokens r where r.session_id=s.id and not r.revoked)
      group by s.user_id having count(distinct s.user_agent)>=3
    ) recent),
    'active',(select count(*) from public.enghub_presence where identity like 'browser:%' and last_seen>now()-interval '168 hours'),
    'inactive',(select count(*) from public.enghub_presence where identity like 'browser:%' and last_seen<=now()-interval '168 hours'),
    'unknown',(select count(*) from auth.users where coalesce(raw_app_meta_data->>'enghub_role','')=''),
    'sessions',(select count(*) from auth.sessions s join auth.users u on u.id=s.user_id where coalesce(u.raw_app_meta_data->>'enghub_role','')='' and exists(select from auth.refresh_tokens t where t.session_id=s.id and not t.revoked)),
    'short',(select count(*) from public.invite_codes where is_active and length(code)<=8),
    'staff',(select count(*) from auth.users where raw_app_meta_data->>'enghub_role' in ('admin','teacher','chapter_representative')),
    'weeklyStaff',(select count(*) from auth.users u join public.enghub_presence p on p.identity='account:'||u.id::text where raw_app_meta_data->>'enghub_role' in ('admin','teacher','chapter_representative') and last_seen>now()-interval '168 hours'),
    'admins',(select count(*) from auth.users where raw_app_meta_data->>'enghub_role'='admin'),
    'verified',(select count(*) from auth.users u where raw_app_meta_data->>'enghub_role'='admin' and exists(select from auth.mfa_factors f where f.user_id=u.id and f.status='verified' and f.factor_type='totp'))
  );
end $$;
revoke all on function public.enghub_security_status() from public,anon;
grant execute on function public.enghub_security_status() to authenticated;
