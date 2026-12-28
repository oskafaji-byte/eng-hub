-- Presence is a rolling count, not proof of identity. Retain history and invitation usage.
create or replace function public.enghub_presence_tick(browser_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  cutoff timestamptz := now()-interval '168 hours';
  actor uuid:=auth.uid();
begin
  if actor is not null and exists(select from auth.users where id=actor and raw_app_meta_data->>'enghub_role' in ('admin','teacher','chapter_representative')) then
    insert into public.enghub_presence(identity,last_seen) values('account:'||actor::text,now())
    on conflict(identity) do update set last_seen=greatest(public.enghub_presence.last_seen,excluded.last_seen);
  elsif actor is null and browser_id is not null then
    update public.enghub_presence set last_seen=greatest(last_seen,now())
    where identity='browser:'||browser_id::text and last_seen>cutoff;
    if not found then return jsonb_build_object('expired',true); end if;
  else raise exception 'Visitor identity is required';
  end if;
  return (select jsonb_build_object('online', count(*) filter(where last_seen>=now()-interval '90 seconds'),
    'total', count(*),'students',count(*) filter(where identity like 'browser:%'))
    from public.enghub_presence p where last_seen>cutoff and
      (identity like 'browser:%' or exists(select from auth.users where 'account:'||id::text=p.identity and raw_app_meta_data->>'enghub_role' in ('admin','teacher','chapter_representative'))));
end $$;
revoke all on function public.enghub_presence_tick(uuid) from public;
grant execute on function public.enghub_presence_tick(uuid) to anon,authenticated;

create or replace function public.enghub_security_status()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if (public.enghub_can_manage_planning() and public.enghub_session_allowed()) is not true then raise exception 'denied'; end if;
  return jsonb_build_object(
    'checked',now(),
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

-- Preserve both existing actor definitions and grants. Fail on unexpected schema drift.
do $migration$
declare
  fn regprocedure;
  definition text;
  previous constant text := $pattern$from public.enghub_presence where identity = 'browser:' || $1::text)$pattern$;
  updated constant text := $pattern$from public.enghub_presence where identity = 'browser:' || $1::text and last_seen > now()-interval '168 hours')$pattern$;
begin
  foreach fn in array array['public.enghub_discussion_actor(uuid)'::regprocedure,'public.eve_enghub_discussion_actor(uuid)'::regprocedure] loop
    definition:=pg_get_functiondef(fn);
    if strpos(definition,previous)=0 then raise exception 'Unknown actor definition'; end if;
    execute replace(definition,previous,updated);
  end loop;
end $migration$;
