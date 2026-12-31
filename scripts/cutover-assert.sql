do $$
declare
 d uuid:=gen_random_uuid();s jsonb;k text; before boolean:=now()<timestamptz '2027-01-01 06:00:00+00';
begin
 select code into k from public.invite_codes where code<>'legacy';
 if has_function_privilege('anon','public.enghub_redeem_invite(text,uuid)','EXECUTE') or has_function_privilege('anon','public.enghub_start_student(text,uuid,inet)','EXECUTE') then raise exception 'direct';end if;
 if public.enghub_start_student(case when before then k else 'legacy' end,d,'192.0.2.1') is not null then raise exception 'wrong window';end if;
 for i in 1..10 loop perform public.enghub_start_student('wrong',gen_random_uuid(),'192.0.2.2');end loop;
 if public.enghub_start_student(case when before then 'legacy' else k end,gen_random_uuid(),'192.0.2.2') is not null then raise exception 'network';end if;
 s:=public.enghub_start_student(case when before then 'legacy' else k end,d,'192.0.2.3');
 if s is null then raise exception 'good';end if;
 if before then
  if not public.enghub_read_session() or not public.enghub_discussion_actor(d) or not (s?'legacy') then raise exception 'legacy';end if;
 else
  if public.enghub_read_session() or public.enghub_discussion_actor((s->>'browser')::uuid) then raise exception 'denied';end if;
  perform set_config('request.headers',jsonb_build_object('x-study-session',s->>'ticket')::text,true);
  if not public.enghub_read_session() or not public.enghub_discussion_actor((s->>'browser')::uuid) then raise exception 'verified';end if;
  if not exists(select from public.enghub_find_room_seat('00000000-0000-0000-0000-000000000001')) or not exists(select from public.eve_enghub_find_room_seat('00000000-0000-0000-0000-000000000001')) then raise exception 'seat access';end if;
  perform public.enghub_end_student();
  if exists(select from public.enghub_find_room_seat('00000000-0000-0000-0000-000000000001')) or exists(select from public.eve_enghub_find_room_seat('00000000-0000-0000-0000-000000000001')) then raise exception 'seat logout';end if;
  if public.enghub_read_session() then raise exception 'logout'; end if;
 end if;
 if has_function_privilege('anon','public.enghub_invite_health()','execute') then raise exception 'health grants';end if;
 begin
   perform public.enghub_invite_health();
   raise exception 'health accepted';
 exception when raise_exception then if sqlerrm<>'denied' then raise;end if;end;
 if exists(select from pg_class where relnamespace='public'::regnamespace and relname~'^(eve_)?(platform_settings|announcements|subjects|materials|study_guides|weekly_classes|room_layouts)$' and (has_table_privilege('anon',oid,'TRUNCATE,TRIGGER,REFERENCES') or not has_table_privilege('anon',oid,'SELECT'))) then raise exception 'guest grants';end if;
 if has_function_privilege('anon','public.enghub_daily_protection()','execute') then raise exception 'monitor grants';end if;
 begin
 perform public.enghub_daily_protection();
 raise exception 'monitor allowed';
 exception when raise_exception then if sqlerrm<>'denied' then raise;end if;end;
 perform set_config('test.admin','yes',true);
 if jsonb_array_length(public.enghub_daily_protection()->'history') is null then raise exception 'history';end if;
 if (public.enghub_daily_protection()->>'transition')::boolean is distinct from before then raise exception 'window';end if;
 if (public.enghub_invite_health()->>'blocked')::int<1 then raise exception 'monitor';end if;
 if (public.enghub_daily_protection()->'issues') ? 'reads' then raise exception 'baseline';end if;
 alter table public.materials disable row level security;
 update cron.job set active=false;
 perform enghub_sessions.check_protection();
 if not ((public.enghub_daily_protection()->'issues') ?& array['reads','schedule']) or not (public.enghub_daily_protection()->>'stale')::boolean then raise exception 'monitor missed';end if;
 perform enghub_sessions.expire_legacy();
 if (select is_active from public.invite_codes where code='legacy')<>before then raise exception 'retire';end if;
end $$;
grant trigger on public.subjects to anon;
create table public.monitor_fixture(id int);
select enghub_sessions.check_protection();
do $$ begin
 if not (select issues @> array['grants','objects'] from enghub_sessions.protection_runs order by run_id desc limit 1)
 then raise exception 'monitor regression'; end if;
end $$;
rollback;
