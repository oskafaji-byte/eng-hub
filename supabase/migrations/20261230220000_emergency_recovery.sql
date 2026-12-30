set local lock_timeout='3s';
create table enghub_sessions.safety_state(
 singleton boolean primary key default true check(singleton),
 paused_until timestamptz
);
insert into enghub_sessions.safety_state default values;
create table enghub_sessions.deleted_content(
 item uuid primary key default gen_random_uuid(),
 source_table text not null,
 snapshot jsonb not null,
 deleted_at timestamptz not null default clock_timestamp(),
 actor uuid
);
create index deleted_content_time on enghub_sessions.deleted_content(deleted_at);
alter table enghub_sessions.safety_state enable row level security;
alter table enghub_sessions.deleted_content enable row level security;
revoke all on enghub_sessions.safety_state,enghub_sessions.deleted_content from public,anon,authenticated;

create function public.enghub_emergency_active() returns boolean
language sql security definer stable set search_path='' as $$
 select coalesce(paused_until>statement_timestamp(),false) from enghub_sessions.safety_state
$$;

create function enghub_sessions.guard_content() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if public.enghub_emergency_active() then
   raise exception 'Emergency read only' using errcode='42501';
 end if;
 return null;
end $$;

create function enghub_sessions.archive_content() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into enghub_sessions.deleted_content(source_table,snapshot,actor)
 values(tg_table_name,to_jsonb(old),auth.uid());
 return null;
end $$;
revoke all on function enghub_sessions.guard_content(),enghub_sessions.archive_content() from public,anon,authenticated;
do $$
declare target text;
begin
 for target in select relname from pg_class where relnamespace='public'::regnamespace
 and relkind='r' and relname ~ '^(eve_)?(subjects|materials|announcements|weekly_classes|study_guides|room_layouts|room_seats|platform_settings|study_attempts|comments|discussion_threads|discussion_posts|discussion_reactions|study_topics|topic_messages)$'
 order by relname loop
  execute format('create trigger emergency_write before insert or update or delete on public.%I for each statement execute function enghub_sessions.guard_content()',target);
  if target ~ '^(eve_)?(subjects|announcements|weekly_classes)$' then
   execute format('create trigger archive_deleted after delete on public.%I for each row execute function enghub_sessions.archive_content()',target);
  end if;
 end loop;
end $$;
create trigger emergency_student before insert on enghub_sessions.student
 for each statement execute function enghub_sessions.guard_content();

create function public.enghub_safety_dashboard() returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if (public.enghub_can_manage_planning() and public.enghub_session_allowed()) is not true then raise exception 'denied'; end if;
 return jsonb_build_object('until',(select paused_until from enghub_sessions.safety_state where paused_until>now()),
 'items',coalesce((select jsonb_agg(jsonb_build_object('id',item,'source',source_table,'title',
 coalesce(snapshot->>'title',snapshot->>'name_ar',snapshot->>'subject',snapshot->>'code','—'),
 'deleted',deleted_at) order by deleted_at desc) from enghub_sessions.deleted_content
 where deleted_at>now()-interval '30 days'),'[]'::jsonb));
end $$;

create function public.enghub_safety_action(operation text, item_id uuid, admin_id uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare
 saved enghub_sessions.deleted_content;
 affected int;
begin
 if admin_id is null then raise exception 'missing actor'; end if;
 if operation in ('pause','resume') then
  update enghub_sessions.safety_state set paused_until=case when operation='pause' then clock_timestamp()+interval '30 minutes' end;
 elsif operation='restore' then
  select * into strict saved from enghub_sessions.deleted_content
   where item=item_id and deleted_at>clock_timestamp()-interval '30 days' for update;
  if saved.source_table !~ '^(eve_)?(subjects|announcements|weekly_classes)$' then raise exception 'unsupported';end if;
  execute format('insert into public.%I select * from jsonb_populate_record(null::public.%I,$1)',saved.source_table,saved.source_table) using saved.snapshot;
  get diagnostics affected=row_count;
  if affected<>1 then raise exception 'restore failed';end if;
  delete from enghub_sessions.deleted_content where item=item_id;
 else raise exception 'unsupported';end if;
 insert into public.enghub_admin_activity(actor,area,action,record_id)
 values(admin_id,'safety',upper(operation),coalesce(item_id::text,'platform'));
 return true;
end $$;
revoke all on function public.enghub_emergency_active(),public.enghub_safety_action(text,uuid,uuid),public.enghub_safety_dashboard() from public,anon,authenticated;
grant execute on function public.enghub_emergency_active(),public.enghub_safety_action(text,uuid,uuid) to service_role;
grant execute on function public.enghub_safety_dashboard() to authenticated;
set local search_path='';
insert into enghub_sessions.protection_baseline
 select object_name from enghub_sessions.protection_objects
 where object_name in ('routine:public.enghub_emergency_active()','routine:public.enghub_safety_action(text,uuid,uuid)','routine:public.enghub_safety_dashboard()')
 on conflict do nothing;
select cron.schedule('enghub-recovery-expiry','17 * * * *',$job$delete from enghub_sessions.deleted_content where deleted_at<=now()-interval '30 days'$job$);
notify pgrst,'reload schema';
grant execute on function public.enghub_emergency_active() to authenticated,anon;
do $$
begin
 if to_regclass('storage.objects') is not null then
  create policy emergency_insert on storage.objects as restrictive for insert to anon,authenticated
   with check (bucket_id not in ('materials','topic-files') or not public.enghub_emergency_active());
  create policy emergency_update on storage.objects as restrictive for update to anon,authenticated
   using (bucket_id not in ('materials','topic-files') or not public.enghub_emergency_active())
   with check (bucket_id not in ('materials','topic-files') or not public.enghub_emergency_active());
  create policy emergency_delete on storage.objects as restrictive for delete to anon,authenticated
   using (bucket_id not in ('materials','topic-files') or not public.enghub_emergency_active());
 end if;
end $$;
