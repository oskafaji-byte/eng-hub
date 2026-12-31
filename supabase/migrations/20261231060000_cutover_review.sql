create or replace function public.enghub_find_room_seat(seat_code uuid)
returns table(student_name text,stage smallint,room text,row_number smallint,seat_number smallint)
language sql stable security definer set search_path='' as $$
 select s.student_name,s.stage,s.room,s.row_number,s.seat_number
 from public.room_seats s where s.lookup_code=seat_code and public.enghub_read_session();
$$;
revoke all on function public.enghub_find_room_seat(uuid) from public;
grant execute on function public.enghub_find_room_seat(uuid) to anon,authenticated;

create or replace function public.eve_enghub_find_room_seat(seat_code uuid)
returns table(student_name text,stage smallint,room text,row_number smallint,seat_number smallint)
language sql stable security definer set search_path='' as $$
 select s.student_name,s.stage,s.room,s.row_number,s.seat_number
 from public.eve_room_seats s where s.lookup_code=seat_code and public.enghub_read_session();
$$;
revoke all on function public.eve_enghub_find_room_seat(uuid) from public;
grant execute on function public.eve_enghub_find_room_seat(uuid) to anon,authenticated;
create or replace function enghub_sessions.check_protection() returns void
language plpgsql security invoker set search_path='' as $$
declare
 flags text[]:='{}';
 today date:=(now() at time zone 'Asia/Baghdad')::date;
begin
 if (select count(*) from pg_class c where c.relnamespace='public'::regnamespace
 and c.relname~'^(eve_)?(platform_settings|announcements|subjects|materials|study_guides|weekly_classes|room_layouts)$'
 and c.relrowsecurity and exists(select from pg_policy p where p.polrelid=c.oid
 and p.polname='require_read_session' and not p.polpermissive and p.polcmd='r'
 and (select oid from pg_roles where rolname='anon')=any(p.polroles)
 and (select oid from pg_roles where rolname='authenticated')=any(p.polroles)
 and pg_get_expr(p.polqual,c.oid) like '%enghub_read_session()%'))<>14
 then flags:=array_append(flags,'reads'); end if;
 if exists(select from pg_class c where c.relnamespace='public'::regnamespace
 and c.relname~'^(eve_)?(subjects|materials|announcements|weekly_classes|study_guides|room_layouts|platform_settings)$'
 and (has_any_column_privilege('anon',c.oid,'INSERT,UPDATE') or has_table_privilege('anon',c.oid,'DELETE,TRUNCATE')))
 then flags:=array_append(flags,'writes');end if;
 if has_column_privilege('anon','public.invite_codes','code','select') or
 has_column_privilege('authenticated','public.invite_codes','code','select') or
 has_function_privilege('anon','public.enghub_redeem_invite(text,uuid)','execute') or
 has_function_privilege('anon','public.enghub_start_student(text,uuid,inet)','execute')
 then flags:=array_append(flags,'invites');end if;
 if not exists(select from cron.job where jobname='enghub-expire-invitations' and active and schedule='0 6 * * *' and command='select enghub_sessions.expire_legacy()')
 then flags:=array_append(flags,'schedule');end if;
 if not exists(select from public.invite_codes where is_active and valid_from<=now() and valid_until>now() and uses_count<coalesce(max_uses,100))
 then flags:=array_append(flags,'capacity');end if;
 if exists(select from public.invite_codes where is_active and valid_until<=now() and now()>valid_until+interval '15 minutes')
 then flags:=array_append(flags,'expired');end if;
 if exists(select from pg_class c where c.relnamespace='public'::regnamespace
 and c.relname~'^(eve_)?(subjects|materials|announcements|weekly_classes|study_guides|room_layouts|platform_settings)$'

 and (has_table_privilege('anon',c.oid,'TRIGGER,REFERENCES') or has_any_column_privilege('anon',c.oid,'REFERENCES')))
 then flags:=array_append(flags,'grants'); end if;
 if exists(select object_name from enghub_sessions.protection_objects
           except select object_name from enghub_sessions.protection_baseline)
 then flags:=array_append(flags,'objects'); end if;
 if now()>=timestamptz '2027-01-01 06:00:00+00' and
   (public.enghub_read_session() is distinct from false or public.enghub_file_session() is distinct from false)
 then flags:=array_append(flags,'gate'); end if;
 if (select count(*) from pg_proc where pronamespace='public'::regnamespace
     and proname in ('enghub_find_room_seat','eve_enghub_find_room_seat')
     and prosrc like '%public.enghub_read_session()%')<>2
 then flags:=array_append(flags,'seats'); end if;
 insert into enghub_sessions.protection_runs(checked,issues) values(clock_timestamp(),flags);
 delete from enghub_sessions.protection_runs where checked<now()-interval '30 days';
 insert into enghub_sessions.daily_protection values(today,now(),flags)
 on conflict(day) do update set checked=excluded.checked,issues=excluded.issues;
 delete from enghub_sessions.daily_protection where day<today-29;
end $$;
revoke all on function enghub_sessions.check_protection() from public,anon,authenticated;
create or replace function public.enghub_daily_protection() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if (public.enghub_can_manage_planning() and public.enghub_session_allowed()) is not true then raise exception 'denied';end if;
 return (select jsonb_build_object('checked',checked,'issues',issues,'transition',now()<timestamptz '2027-01-01 06:00:00+00',
 'awaiting',checked<timestamptz '2027-01-01 06:00:00+00',
 'history',(select jsonb_agg(h order by h.run_id desc) from
 (select run_id,checked,issues from enghub_sessions.protection_runs order by run_id desc limit 30) h),
 'stale',checked<now()-interval '26 hours'
 or not exists(select from cron.job where jobname='enghub-daily-protection' and active and schedule='20 6 * * *' and command='select enghub_sessions.check_protection()'))
 from enghub_sessions.daily_protection order by day desc limit 1);
end $$;
revoke all on function public.enghub_daily_protection() from public,anon,authenticated;
grant execute on function public.enghub_daily_protection() to authenticated;
select enghub_sessions.check_protection();
select cron.schedule('enghub-post-transition','2 6 1 1 *',
 $job$select enghub_sessions.check_protection() where current_date=date '2027-01-01'$job$);
notify pgrst,'reload schema';
