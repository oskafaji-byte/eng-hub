set local lock_timeout='3s';
alter table public.enghub_admin_activity add column changes jsonb;
create or replace function public.enghub_record_admin_activity() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  item jsonb;
  before_row jsonb;
  delta jsonb;
begin
  if tg_op='DELETE' then item:=to_jsonb(old); else item:=to_jsonb(new); end if;
  if tg_op='UPDATE' then
    before_row:=to_jsonb(old);
    select jsonb_object_agg(k,jsonb_build_array(before_row->k,item->k)) into delta
    from unnest(array['stage','semester','role','category','file_size_kb','is_pinned','priority','weekday','starts_at','ends_at','exam_date','registration_mode','posting_gap','default_stage','retention_days','timetable_transposed']) as keys(k)
    where before_row->k is distinct from item->k;
  end if;
  insert into public.enghub_admin_activity(actor,area,action,record_id,changes)
  values(auth.uid(),tg_table_name,tg_op,left(item->>'id',64),delta);
  return null;
end;
$$;
create function public.enghub_my_sessions() returns table(sid uuid,started timestamptz,last_seen timestamptz,device text,is_current boolean)
language sql stable security definer set search_path='' as $$
 select s.id,s.created_at,coalesce(s.refreshed_at,s.created_at),
 case when s.user_agent ilike '%android%' then 'Android'
 when s.user_agent ~* '(iPhone|iPad)' then 'iOS'
 when s.user_agent ilike '%Windows%' then 'Windows'
 when s.user_agent ilike '%Macintosh%' then 'Mac'
 when s.user_agent ilike '%Linux%' then 'Linux' else '—' end,
 s.id::text=auth.jwt()->>'session_id'
 from auth.sessions s where s.user_id=auth.uid() and (s.not_after is null or s.not_after>now())
 and public.enghub_session_allowed()
 and exists(select from auth.sessions a where a.id::text=auth.jwt()->>'session_id' and a.user_id=auth.uid() and (a.not_after is null or a.not_after>now()))
 order by s.created_at desc;
$$;
create function public.enghub_end_other_session(target uuid) returns boolean
language plpgsql security definer set search_path='' as $$
begin
  if not exists(select from public.enghub_my_sessions() where sid=target and not is_current) then return false; end if;
  delete from auth.sessions where id=target and user_id=auth.uid() and id::text<>auth.jwt()->>'session_id';
  return found;
end;
$$;
revoke all on function public.enghub_my_sessions(),public.enghub_end_other_session(uuid) from public,anon;
grant execute on function public.enghub_my_sessions(),public.enghub_end_other_session(uuid) to authenticated;
