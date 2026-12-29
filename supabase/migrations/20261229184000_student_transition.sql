set local lock_timeout='3s';
alter table public.invite_codes add column valid_from timestamptz not null default '-infinity', add column valid_until timestamptz not null default 'infinity';
update public.invite_codes set valid_until=timestamptz '2027-01-01 06:00:00+00';
create function public.enghub_invite_window() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='INSERT' then
   if now()<timestamptz '2027-01-01 06:00:00+00' and new.valid_from<timestamptz '2027-01-01 06:00:00+00' then new.valid_until:=timestamptz '2027-01-01 06:00:00+00';end if;
 else
   if new.valid_until<>old.valid_until or new.valid_from<>old.valid_from then raise exception 'Fixed invitation schedule';end if;
   if new.is_active and now()>=new.valid_until then raise exception 'Expired invitation';end if;
 end if;
 return new;
end $$;
revoke all on function public.enghub_invite_window() from public,anon,authenticated;
create trigger invite_window before insert or update on public.invite_codes for each row execute function public.enghub_invite_window();
revoke insert,update,delete on public.subjects,public.eve_subjects,public.announcements,public.eve_announcements,public.invite_codes from anon;
create or replace function public.enghub_redeem_invite(invite_code text, browser_id uuid)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  assigned_stage integer;
  network text := nullif(current_setting('request.headers', true),'')::jsonb ->> 'cf-connecting-ip';
  pepper text := (select salt::text from enghub_login.config);
  device_key text := encode(sha256(convert_to(pepper || floor(extract(epoch from now())/60)::text || 'device' || browser_id::text,'UTF8')), 'hex');
  net_key text := encode(sha256(convert_to(pepper || floor(extract(epoch from now())/60)::text || 'network' || nullif(network,''),'UTF8')), 'hex');
  key_id text;
  n integer;
begin
  if browser_id is null then return false; end if;
  delete from enghub_login.windows where fingerprint in (
    select fingerprint from enghub_login.windows where expires < now() - interval '1 day'
    order by expires, fingerprint limit 100 for update skip locked
  );
  -- Lock shared network first. A network quota is supplemental when the gateway supplies it.
  foreach key_id in array array[net_key, device_key] loop
    continue when key_id is null;
    insert into enghub_login.windows as w (fingerprint,device_scope,expires)
      values (key_id,key_id=device_key,date_trunc('minute',now())+interval '1 minute')
      on conflict (fingerprint) do update set failures=w.failures
      returning failures into n;
    if n >= (case when key_id=device_key then 5 else 10 end) then
      update enghub_login.windows set blocked=blocked+1 where fingerprint=key_id;
      return false;
    end if;
  end loop;

  if length(invite_code) between 1 and 64 then
    update public.invite_codes set uses_count=uses_count+1
      where id=(select id from public.invite_codes where upper(code)=upper(btrim(invite_code)) order by id limit 1)
        and is_active and now()>=valid_from and now()<valid_until and uses_count < coalesce(max_uses,100)
      returning discussion_stage into assigned_stage;
    if found then
      insert into public.enghub_presence (identity,last_seen)
        values ('browser:' || browser_id::text,now())
        on conflict (identity) do update set last_seen=greatest(public.enghub_presence.last_seen,excluded.last_seen);
      insert into public.discussion_device_stages (device,stage)
        select browser_id,coalesce(assigned_stage,default_stage) from public.discussion_settings where id=1
        on conflict (device) do update set stage=excluded.stage;
      return true;
    end if;
  end if;
  update enghub_login.windows set failures=failures+1 where fingerprint in (device_key,net_key);
  return false;
end $$;
create schema enghub_sessions;
revoke all on schema enghub_sessions from public, anon, authenticated;
create table enghub_sessions.student (
 browser uuid primary key, digest bytea not null unique, valid_until timestamptz not null
);
alter table enghub_sessions.student enable row level security;
revoke all on enghub_sessions.student from public,anon,authenticated;

create function enghub_sessions.current_browser() returns uuid
language sql stable security definer set search_path='' as $$
 select browser from enghub_sessions.student
 where digest=sha256(convert_to(nullif(current_setting('request.headers',true),'')::jsonb->>'x-study-session','UTF8'))
 and valid_until>now() and auth.uid() is null
$$;
revoke all on function enghub_sessions.current_browser() from public,anon,authenticated;

create table enghub_sessions.attempts(device uuid primary key,window_start timestamptz not null,attempts int not null);
alter table enghub_sessions.attempts enable row level security;
revoke all on enghub_sessions.attempts from public,anon,authenticated;
create function public.enghub_start_student(invite_code text,attempt_id uuid,source_ip inet) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 tries int;
 b uuid:=gen_random_uuid();
 secret text:=gen_random_uuid()::text||gen_random_uuid()::text;
begin
 if auth.uid() is not null then return null;end if;
 -- Preserve a device throttle even though browser identities are issued server-side.
 if attempt_id is null or source_ip is null then return null;end if;
 perform set_config('request.headers',jsonb_build_object('cf-connecting-ip',network(set_masklen(source_ip,case when family(source_ip)=6 then 64 else 32 end))::text)::text,true);
 if now()<timestamptz '2027-01-01 06:00:00+00' then b:=attempt_id;end if;
 delete from enghub_sessions.attempts where window_start<date_trunc('minute',now());
 insert into enghub_sessions.attempts as a values(attempt_id,date_trunc('minute',now()),1)
 on conflict (device) do update set attempts=least(a.attempts+1,6)
 returning attempts into tries;
 if tries>5 then return null;end if;
 if not coalesce(public.enghub_redeem_invite(invite_code,b),false) then return null;end if;
 if now()<timestamptz '2027-01-01 06:00:00+00' then return jsonb_build_object('legacy',true);end if;
 insert into enghub_sessions.student values(b,sha256(convert_to(secret,'UTF8')),now()+interval '168 hours');
 return jsonb_build_object('browser',b,'ticket',secret);
end $$;
revoke all on function public.enghub_start_student(text,uuid,inet) from public,anon,authenticated;
grant execute on function public.enghub_start_student(text,uuid,inet) to service_role;
revoke all on function public.enghub_redeem_invite(text,uuid) from public,anon,authenticated;

create function public.enghub_end_student() returns void language sql security definer set search_path='' as $$
 delete from enghub_sessions.student where browser=enghub_sessions.current_browser()
$$;
revoke all on function public.enghub_end_student() from public,authenticated;
grant execute on function public.enghub_end_student() to anon;

create function public.enghub_read_session() returns boolean language plpgsql stable security definer set search_path='' as $$
begin
 if now()<timestamptz '2027-01-01 06:00:00+00' then return true;end if;
 if auth.uid() is null then return enghub_sessions.current_browser() is not null;end if;
 if coalesce(auth.jwt()->'app_metadata'->>'enghub_role','') not in ('teacher','chapter_representative','admin') then return false;end if;
 perform public.enghub_check_api_session();
 return true;
exception when insufficient_privilege then return false;
end $$;
revoke all on function public.enghub_read_session() from public;
grant execute on function public.enghub_read_session() to anon,authenticated;

alter function public.enghub_presence_tick(uuid) rename to enghub_presence_base;
revoke all on function public.enghub_presence_base(uuid) from public,anon,authenticated;
create function public.enghub_presence_tick(browser_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if now()<timestamptz '2027-01-01 06:00:00+00' then return public.enghub_presence_base(browser_id);end if;
 if auth.uid() is null then
  if browser_id is null or browser_id is distinct from enghub_sessions.current_browser() then return '{"expired":true}'::jsonb;end if;
  perform 1 from enghub_sessions.student where browser=browser_id for update;
  if not found then return '{"expired":true}'::jsonb;end if;
 end if;
 result:=public.enghub_presence_base(browser_id);
 if auth.uid() is null and not (result?'expired') then
  update enghub_sessions.student set valid_until=now()+interval '168 hours' where browser=browser_id;
 end if;
 return result;
end $$;
revoke all on function public.enghub_presence_tick(uuid) from public;
grant execute on function public.enghub_presence_tick(uuid) to anon,authenticated;

do $$
declare t text; p text;
begin
 foreach p in array array['','eve_'] loop
  foreach t in array array['subjects','materials','weekly_classes','announcements','platform_settings','study_guides','room_layouts'] loop
   execute format('create policy require_read_session on public.%I as restrictive for select to anon,authenticated using ((select public.enghub_read_session()))',p||t);
  end loop;
 end loop;
end $$;

do $gate$
declare f regprocedure; def text;
  old_pred text:=$old$from public.enghub_presence where identity = 'browser:' || $1::text$old$;
begin
 foreach f in array array['public.enghub_discussion_actor(uuid)'::regprocedure,'public.eve_enghub_discussion_actor(uuid)'::regprocedure] loop
  def:=pg_get_functiondef(f);
  if strpos(def,old_pred)=0 then raise exception 'actor definition drift';end if;
  execute replace(def,old_pred,old_pred||$rule$ and (now()<timestamptz '2027-01-01 06:00:00+00' or enghub_sessions.current_browser()=$1)$rule$);
 end loop;
end $gate$;

create function public.enghub_verify_student(device uuid) returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(device=enghub_sessions.current_browser(),false)
$$;
revoke all on function public.enghub_verify_student(uuid) from public,authenticated;
grant execute on function public.enghub_verify_student(uuid) to anon,service_role;
-- Close outdated write grants. Students still read through RLS after the transition.
revoke all on function public.enghub_redeem_invite(text,uuid) from service_role;
create function public.enghub_transition_clock() returns timestamptz language sql stable security invoker set search_path='' as $$select now()$$;
revoke all on function public.enghub_transition_clock() from public;
grant execute on function public.enghub_transition_clock() to anon,authenticated,service_role;
create function public.enghub_file_session() returns boolean language sql stable security definer set search_path='' as $$
 select public.enghub_read_session()
$$;
revoke all on function public.enghub_file_session() from public;
grant execute on function public.enghub_file_session() to anon,authenticated;
create function enghub_sessions.expire_legacy() returns void language plpgsql security definer set search_path='' as $$
begin
 update public.invite_codes set is_active=false where is_active and valid_until<=now();
 delete from enghub_sessions.student where valid_until<=now();
end $$;
revoke all on function enghub_sessions.expire_legacy() from public,anon,authenticated;
select cron.schedule('enghub-expire-invitations','0 6 * * *','select enghub_sessions.expire_legacy()');
-- The new invitation is never returned by this migration.
insert into public.invite_codes(label,max_uses,is_active,valid_from)
values('دخول الطلبة من الجمعة ١ كانون الثاني ٢٠٢٧ الساعة ٩ صباحاً',300,true,timestamptz '2027-01-01 06:00:00+00');
notify pgrst,'reload schema';
