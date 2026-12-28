set local lock_timeout='3s';
alter table public.enghub_admin_activity
 add column actor_role text, add column study_period text,
 add column outcome text, add column operation_id uuid;

create or replace function public.enghub_classify_activity() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  op text:=new.changes#>>'{operation,1}';
begin
  if new.actor is not null then
    select raw_app_meta_data->>'enghub_role' into new.actor_role from auth.users where id=new.actor;
  end if;
  if new.actor_role is null or new.actor_role not in ('admin','teacher','chapter_representative') then
    new.actor_role:='unknown';
  end if;
  new.study_period:=case when left(new.area,4)='eve_' then 'evening'
    when new.area in ('subjects','subject_admin','materials','weekly_classes','announcements','room_seats','room_layouts','study_guides','discussion_settings','discussion_mutes','platform_settings') then 'morning'
    else 'shared' end;
  new.outcome:=case when new.action='DENIED_BURST' then 'denied'
    when new.action like '%REQUEST' then 'requested'
    when new.action like '%FAILED' or new.action like '%ERROR' then 'failed'
    when new.action like '%UNKNOWN' then 'unknown'
    when new.action in ('INSERT','UPDATE','DELETE','RESET','CREATED','REVEAL') or new.action like '%ACCEPTED' then 'accepted'
    else 'unknown' end;
  if op ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then new.operation_id:=op::uuid; end if;
  return new;
end $$;
revoke all on function public.enghub_classify_activity() from public,anon,authenticated;
create trigger enghub_classify before insert on public.enghub_admin_activity
 for each row execute function public.enghub_classify_activity();

create or replace function public.enghub_record_admin_activity() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  prev jsonb:='{}'; curr jsonb:='{}'; delta jsonb;
  actor_id uuid:=auth.uid();
  headers jsonb;
  op uuid;
begin
  if tg_op<>'INSERT' then prev:=to_jsonb(old); end if;
  if tg_op<>'DELETE' then curr:=to_jsonb(new); end if;
  if auth.role()='service_role' and tg_table_name in ('subjects','eve_subjects') then
    headers:=current_setting('request.headers',true)::jsonb;
    if headers->>'x-audit-actor' ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
      and headers->>'x-audit-operation' ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then
      actor_id:=(headers->>'x-audit-actor')::uuid;
      op:=(headers->>'x-audit-operation')::uuid;
    end if;
  end if;
  select jsonb_object_agg(k,jsonb_build_array(prev->k,curr->k)) into delta
  from unnest(array['stage','semester','role','category','file_size_kb','is_pinned','priority','weekday','starts_at','ends_at','exam_date','registration_mode','posting_gap','default_stage','retention_days','timetable_transposed','is_active','max_uses','discussion_stage']) as keys(k)
  where prev->k is distinct from curr->k;
  if tg_op='UPDATE' then
    select coalesce(delta,'{}')||coalesce(jsonb_object_agg(k||'_changed',jsonb_build_array(false,true)),'{}') into delta
    from unnest(array['title','name_ar','name_en','file_url','body','content']) as keys(k)
    where prev->k is distinct from curr->k;
  end if;
  insert into public.enghub_admin_activity(actor,area,action,record_id,changes,operation_id)
    values(actor_id,tg_table_name,tg_op,left(coalesce(curr->>'id',prev->>'id'),64),delta,op);
  return null;
end $$;
revoke all on function public.enghub_record_admin_activity() from public,anon,authenticated;
