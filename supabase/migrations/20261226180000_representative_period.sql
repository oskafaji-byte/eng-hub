-- Scope representative writes without altering account identities, read access or course copying.
create or replace function public.enghub_staff_scope(target_period text, target_stage integer)
returns boolean language sql stable security definer set search_path=''
as $$
 select exists(select 1 from auth.users u
 where u.id=auth.uid()
 and u.raw_app_meta_data->>'enghub_temporary_password' is distinct from 'true'
 and (u.raw_app_meta_data->>'enghub_role' in ('admin','teacher')
 or (u.raw_app_meta_data->>'enghub_role'='chapter_representative'
 and coalesce(u.raw_app_meta_data->>'enghub_period','morning')=target_period
 and u.raw_app_meta_data->>'enghub_stage'=target_stage::text)))
$$;
revoke all on function public.enghub_staff_scope(text,integer) from public,anon;
grant execute on function public.enghub_staff_scope(text,integer) to authenticated;

do $scope$
declare
 prefix text; shift text; condition text; code text; updated text;
begin
 foreach prefix in array array['','eve_'] loop
  shift:=case when prefix='' then 'morning' else 'evening' end;
  condition:=format('public.enghub_staff_scope(%L,stage)',shift);
  execute format('alter policy "Publish announcements" on public.%I with check (public.enghub_can_manage_notices(''publish_announcements'') and %s)',prefix||'announcements',condition);
  condition:='(public.enghub_can_manage_notices(''manage_announcements'') or public.enghub_can_manage_notices(''edit_announcements'')) and '||condition;
  execute format('alter policy "Update announcements" on public.%I using (%s) with check (%s)',prefix||'announcements',condition,condition);
  condition:=replace(condition,'edit_announcements','delete_announcements');
  execute format('alter policy "Delete announcements" on public.%I using (%s)',prefix||'announcements',condition);
  condition:=format('exists(select 1 from public.%I lesson where lesson.id=%I.lesson_id and public.enghub_can_edit_study_guide(lesson.stage) and public.enghub_staff_scope(%L,lesson.stage))',prefix||'weekly_classes',prefix||'study_guides',shift);
  execute format('alter policy study_guides_edit on public.%I using (%s) with check (%s)',prefix||'study_guides',condition,condition);
  -- Preserve the period-specific student branch and existing permissions of each actor function.
  select pg_get_functiondef(to_regprocedure('public.'||prefix||'enghub_discussion_actor(uuid)')) into strict code;
  updated:=replace(code,'select id, raw_app_meta_data->>''enghub_role'',',format('select id, case when raw_app_meta_data->>''enghub_role''=''chapter_representative'' and coalesce(raw_app_meta_data->>''enghub_period'',''morning'')<>%L then ''student'' else raw_app_meta_data->>''enghub_role'' end,',shift));
  if updated is null or updated=code then raise exception 'Unrecognized discussion actor';end if;
  execute updated;
 end loop;
end
$scope$;
-- Preserve previous defaults for accounts provisioned before granular permissions.
do $patch$
declare f record; code text; updated text; patched integer:=0;
begin
 for f in select oid,proname from pg_proc where pronamespace='public'::regnamespace
 and proname ~ '^(eve_)?enghub_(quiz|discussion_channels|discussion_admin|copy_course)$'
 loop
  code:=pg_get_functiondef(f.oid);
  case
   when f.proname like '%copy_course' then
    updated:=replace(code,'if meta->>''enghub_role''<>''admin'' and meta->>''enghub_stage''',
     $body$if meta->>'enghub_role'<>'admin' and meta->>'enghub_grants_version' is not null
      and not coalesce((meta->'enghub_permissions') ? 'copy_courses',false) then raise exception 'denied'; end if;
     if meta->>'enghub_role'<>'admin' and meta->>'enghub_stage'$body$);
   when f.proname like '%quiz' then
    updated:=replace(code,'if action_name=''create'' then',
     $body$if action_name='create' then
      if person.role <> 'admin' and not exists(select 1 from auth.users where id=auth.uid()
        and (raw_app_meta_data->>'enghub_grants_version' is null or (raw_app_meta_data->'enghub_permissions') ? 'host_quiz'))
      then raise exception 'quiz_unavailable'; end if;$body$);
   when f.proname like '%discussion_channels' then
    updated:=replace(code,'viewer.role = ''chapter_representative'' and cfg.stage_channel','viewer.role in (''teacher'',''chapter_representative'') and cfg.stage_channel');
   when f.proname like '%discussion_admin' then
    updated:=replace(code,'reviewer.role <> ''chapter_representative'' or operation','reviewer.role not in (''teacher'',''chapter_representative'') or operation');
  end case;
  if f.proname like '%discussion_%' then
    if position($test$(raw_app_meta_data->'enghub_permissions') ? 'moderate_stage_discussions'$test$ in code)=0 then raise exception 'Missing moderator check';end if;
    updated:=replace(updated,$test$(raw_app_meta_data->'enghub_permissions') ? 'moderate_stage_discussions'$test$,
     $gate$case raw_app_meta_data->>'enghub_role'
      when 'chapter_representative' then (raw_app_meta_data->'enghub_permissions') ? 'moderate_stage_discussions'
      when 'teacher' then raw_app_meta_data->>'enghub_grants_version'='2' and (raw_app_meta_data->'enghub_permissions') ? 'teacher_stage_reports'
      else false end$gate$);
    if f.proname like '%discussion_admin' and (position('assigned_stage := reviewer.stage' in updated)=0 or position('assigned_stage is not null or item.actor is null' in updated)=0) then raise exception 'Missing report limits';end if;
  end if;
  if updated is null or code=updated then raise exception 'Unexpected staff function %',f.proname; end if;
  execute updated;
  patched:=patched+1;
 end loop;
 if patched<>7 then raise exception 'Unexpected function count'; end if;
end
$patch$;
notify pgrst,'reload schema';
