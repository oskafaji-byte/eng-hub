set local lock_timeout='4s';
set local search_path='';
-- A separate catalog. No morning content or chat history is copied.
do $clone$
declare
 names text[]:=array['platform_settings','subjects','materials','announcements','comments','room_layouts','room_seats','weekly_classes','study_guides','study_attempts','discussion_settings','discussion_mutes','discussion_audit','discussion_threads','discussion_posts','discussion_reports','discussion_reactions'];
 funcs text[]:=array['delete_empty_subject','enghub_timetable_subject_match','enghub_link_new_catalog_subject','enghub_link_timetable_subject','enghub_check_layout_bounds','enghub_check_seat_bounds','enghub_check_weekly_class_conflicts','enghub_find_room_seat','enghub_rotate_seat_code','enghub_append_study_question','enghub_study_guide_source','enghub_record_study_attempt','enghub_study_results','enghub_resend_notice','enghub_discussion_actor','enghub_discussion_channels','enghub_program_chat_unread','enghub_discussion','enghub_discussion_admin','enghub_trim_discussions','enghub_quiz'];
 pattern text:='\mpublic\.('||array_to_string(names||funcs,'|')||')\M';
 n text; q text; dst text; src text; obj text; f record; rec record; ids oid[]:='{}'; roles text; grantrow record;
begin
 foreach n in array names||array['rounds','votes'] loop
   src:=case when n in ('rounds','votes') then 'enghub_learning.' else 'public.' end||n;
   dst:=replace(src,'.','.eve_');
   ids:=array_append(ids,src::regclass::oid);
   execute format('create table %s (like %s including all)',dst,src);
   execute format('alter table %s enable row level security',dst);
   execute format('revoke all on %s from public,anon,authenticated,service_role',dst);
   for grantrow in select grantee,privilege_type from information_schema.table_privileges where table_schema=split_part(src,'.',1) and table_name=n and grantee in ('anon','authenticated','service_role') loop
     execute format('grant %s on %s to %I',grantrow.privilege_type,dst,grantrow.grantee);
   end loop;
   for grantrow in select grantee,privilege_type,column_name from information_schema.column_privileges c where c.table_schema=split_part(src,'.',1) and c.table_name=n and grantee in ('anon','authenticated') and not exists(select from information_schema.table_privileges t where (t.table_schema,t.table_name,t.grantee,t.privilege_type)=(c.table_schema,c.table_name,c.grantee,c.privilege_type)) loop
     execute format('grant %s (%I) on %s to %I',grantrow.privilege_type,grantrow.column_name,dst,grantrow.grantee);
   end loop;
   if exists(select from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=n) then
     execute format('alter publication supabase_realtime add table %s',dst);
   end if;
 end loop;
 insert into public.eve_platform_settings select * from public.platform_settings;
 insert into public.eve_discussion_settings select * from public.discussion_settings;
 foreach n in array funcs loop
   select * into strict f from pg_proc where pronamespace='public'::regnamespace and proname=n;
   q:=regexp_replace(pg_get_functiondef(f.oid),pattern,'public.eve_\1','g');
   q:=regexp_replace(q,'enghub_learning\.(rounds|votes)\M','enghub_learning.eve_\1','g');
   if q not like '%FUNCTION public.eve_%' then raise exception 'Unsafe target %',n; end if;
   execute q;
   obj:=format('public.eve_%s(%s)',n,oidvectortypes(f.proargtypes));
   execute 'revoke all on function '||obj||' from public,anon,authenticated,service_role';
   foreach roles in array array['anon','authenticated','service_role'] loop
     if has_function_privilege(roles,f.oid,'EXECUTE') then execute format('grant execute on function %s to %I',obj,roles); end if;
   end loop;
 end loop;
 for rec in select conrelid,conname,pg_get_constraintdef(oid) def from pg_constraint where conrelid=any(ids) and contype='f' loop
   q:=regexp_replace(rec.def,pattern,'public.eve_\1','g');
   q:=regexp_replace(q,'enghub_learning\.(rounds|votes)\M','enghub_learning.eve_\1','g');
   execute format('alter table %s add constraint %I %s',replace(rec.conrelid::regclass::text,'.','.eve_'),rec.conname,q);
 end loop;
 for rec in select * from pg_policies where schemaname='public' and tablename=any(names) loop
   select string_agg(case when r='public' then 'public' else quote_ident(r) end,',') into roles from unnest(rec.roles) r;
   q:=format('create policy %I on public.eve_%s as %s for %s to %s',rec.policyname,rec.tablename,rec.permissive,rec.cmd,roles)
    ||coalesce(' using ('||rec.qual||')','')||coalesce(' with check ('||rec.with_check||')','');
   q:=regexp_replace(q,pattern,'public.eve_\1','g');
   execute regexp_replace(q,'\mstudy_guides\.lesson_id','eve_study_guides.lesson_id','g');
 end loop;
 for rec in select pg_get_triggerdef(oid) def from pg_trigger where tgrelid=any(ids) and not tgisinternal loop
   q:=regexp_replace(rec.def,pattern,'public.eve_\1','g');
   if q not like '% ON public.eve_%' then raise exception 'Invalid trigger'; end if;
   execute q;
 end loop;
end
$clone$;
notify pgrst,'reload schema';
