create table enghub_sessions.security_devices(
 endpoint text primary key check(length(endpoint) between 40 and 1024),
 session_id uuid not null references auth.sessions(id) on delete cascade,
 registered timestamptz not null default now()
);
create table enghub_sessions.signal_limits(
 kind text primary key, sent_at timestamptz not null
);
alter table enghub_sessions.security_devices enable row level security;
alter table enghub_sessions.signal_limits enable row level security;
revoke all on enghub_sessions.security_devices,enghub_sessions.signal_limits from public,anon,authenticated;

create function public.enghub_security_device(dest text, operation text) returns boolean
language plpgsql security definer set search_path='' as $$
declare sid uuid:=(auth.jwt()->>'session_id')::uuid;
begin
 if (public.enghub_can_manage_planning() and public.enghub_session_allowed()) is not true
 or not exists(select from auth.sessions where id=sid and user_id=auth.uid() and (not_after is null or not_after>now()))
 then raise exception 'denied';end if;
 if operation='remove' then
  delete from enghub_sessions.security_devices where endpoint=dest and session_id=sid;
  return true;
 elsif operation='add' then
  if dest !~ '^https://(fcm\.googleapis\.com/(fcm|wp)/send|updates\.push\.services\.mozilla\.com/wpush/v[12]|web\.push\.apple\.com)/[A-Za-z0-9_:-]{32,}$' then raise exception 'invalid';end if;
  perform pg_advisory_xact_lock(hashtext(sid::text));
  delete from enghub_sessions.security_devices where session_id=sid;
  insert into enghub_sessions.security_devices(endpoint,session_id) values(dest,sid)
   on conflict(endpoint) do update set session_id=excluded.session_id,registered=now();
 elsif operation<>'status' then raise exception 'invalid';
 end if;
 return exists(select from enghub_sessions.security_devices where endpoint=dest and session_id=sid and registered>now()-interval '90 days');
end $$;

create function public.enghub_security_signal(kind_in text) returns table(dest text)
language plpgsql security definer set search_path='' as $$
begin
 if kind_in not in ('DENIED_BURST','FILE_SURGE','JOIN_SURGE','INVITE_SURGE','SUBJECT_DELETE','EMERGENCY') then raise exception 'invalid';end if;
 insert into enghub_sessions.signal_limits values(kind_in,now()) on conflict(kind) do update set sent_at=now()
 where enghub_sessions.signal_limits.sent_at<now()-interval '10 minutes';
 if not found then return;end if;
 if kind_in in ('FILE_SURGE','JOIN_SURGE','INVITE_SURGE') then
  insert into public.enghub_admin_activity(area,action,record_id) values('behavior',kind_in,'aggregate');
 end if;
 delete from enghub_sessions.security_devices where registered<=now()-interval '90 days';
 return query select d.endpoint from enghub_sessions.security_devices d
 join auth.sessions s on s.id=d.session_id join auth.users u on u.id=s.user_id
 where (s.not_after is null or s.not_after>now()) and (u.banned_until is null or u.banned_until<=now())
 and u.raw_app_meta_data->>'enghub_role'='admin' and u.raw_app_meta_data->>'enghub_temporary_password' is distinct from 'true';
end $$;
revoke all on function public.enghub_security_device(text,text),public.enghub_security_signal(text) from public,anon,authenticated;
grant execute on function public.enghub_security_signal(text) to service_role;
grant execute on function public.enghub_security_device(text,text) to authenticated;
set local search_path='';
insert into enghub_sessions.protection_baseline select object_name from enghub_sessions.protection_objects
 where object_name in ('routine:public.enghub_security_signal(text)','routine:public.enghub_security_device(text,text)') on conflict do nothing;
notify pgrst,'reload schema';
