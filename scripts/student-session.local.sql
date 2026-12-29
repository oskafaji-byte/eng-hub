-- LOCAL ONLY. Separate from the migration pipeline. Requires a coordinated client cutover.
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
create function public.enghub_start_student(invite_code text,attempt_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 tries int;
 b uuid:=gen_random_uuid();
 secret text:=gen_random_uuid()::text||gen_random_uuid()::text;
begin
 if auth.uid() is not null then return null;end if;
 -- Preserve a device throttle even though browser identities are issued server-side.
 if attempt_id is null then return null;end if;
 delete from enghub_sessions.attempts where window_start<date_trunc('minute',now());
 insert into enghub_sessions.attempts as a values(attempt_id,date_trunc('minute',now()),1)
 on conflict (device) do update set attempts=least(a.attempts+1,6)
 returning attempts into tries;
 if tries>5 then return null;end if;
 if not coalesce(public.enghub_redeem_invite(invite_code,b),false) then return null;end if;
 insert into enghub_sessions.student values(b,sha256(convert_to(secret,'UTF8')),now()+interval '168 hours');
 return jsonb_build_object('browser',b,'ticket',secret);
end $$;
revoke all on function public.enghub_start_student(text,uuid) from public,authenticated;
grant execute on function public.enghub_start_student(text,uuid) to anon;
revoke all on function public.enghub_redeem_invite(text,uuid) from public,anon,authenticated;

create function public.enghub_end_student() returns void language sql security definer set search_path='' as $$
 delete from enghub_sessions.student where browser=enghub_sessions.current_browser()
$$;
revoke all on function public.enghub_end_student() from public,authenticated;
grant execute on function public.enghub_end_student() to anon;

create function public.enghub_read_session() returns boolean language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null then return enghub_sessions.current_browser() is not null;end if;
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
  execute replace(def,old_pred,old_pred||' and enghub_sessions.current_browser()=$1');
 end loop;
end $gate$;

create function public.enghub_verify_student(device uuid) returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(device=enghub_sessions.current_browser(),false)
$$;
revoke all on function public.enghub_verify_student(uuid) from public,authenticated;
grant execute on function public.enghub_verify_student(uuid) to anon;
