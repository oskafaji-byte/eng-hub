-- Eng Hub | Run once in Supabase SQL Editor as the project owner.
-- No student records are updated. Re-running is safe.
begin;
set local lock_timeout='5s';
create or replace function public.enghub_session_allowed()
returns boolean language sql stable security definer set search_path='' as $$
  select coalesce(auth.jwt()->>'aal'='aal2', false) or not exists(
    select 1 from auth.mfa_factors where user_id=auth.uid() and status='verified'
  );
$$;
revoke all on function public.enghub_session_allowed() from public;
grant execute on function public.enghub_session_allowed() to authenticated, service_role;

create or replace function public.enghub_check_api_session()
returns void language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is not null and not public.enghub_session_allowed() then
    raise insufficient_privilege using message='Two-factor authentication required';
  end if;
end;
$$;
revoke all on function public.enghub_check_api_session() from public;
grant execute on function public.enghub_check_api_session() to anon,authenticated,service_role;
-- Never replace a different custom pre-request hook.
do $$
begin
  if exists(select 1 from pg_db_role_setting s cross join lateral unnest(s.setconfig) opt
    where s.setrole in (0,'authenticator'::regrole) and s.setdatabase in (0,(select oid from pg_database where datname=current_database()))
    and opt like 'pgrst.db_pre_request=%' and opt not in ('pgrst.db_pre_request=','pgrst.db_pre_request=public.enghub_check_api_session')) then
    raise exception 'Existing pre-request hook detected. Integrate the session check before applying.';
  end if;
end;
$$;
alter role authenticator set pgrst.db_pre_request='public.enghub_check_api_session';

create or replace function public.enghub_admin_write()
returns boolean language sql stable security definer set search_path='' as $$
  select public.enghub_can_manage_planning() and public.enghub_session_allowed();
$$;
revoke all on function public.enghub_admin_write() from public;
grant execute on function public.enghub_admin_write() to anon,authenticated,service_role;

drop policy if exists "Public write settings" on public.platform_settings;
drop policy if exists "Public write materials" on public.materials;
do $$
declare tbl text;
begin
  foreach tbl in array array['materials','platform_settings'] loop
    execute format('alter table public.%I enable row level security',tbl);
    execute format('revoke insert,update,delete,truncate on public.%I from public,anon',tbl);
    execute format('revoke truncate on public.%I from authenticated',tbl);
    execute format('grant insert,update,delete on public.%I to authenticated',tbl);
    execute format('drop policy if exists enghub_admin_changes on public.%I',tbl);
    execute format('create policy enghub_admin_changes on public.%I for all to authenticated using ((select public.enghub_admin_write())) with check ((select public.enghub_admin_write()))',tbl);
    execute format('drop policy if exists enghub_guard_insert on public.%I',tbl);
    execute format('drop policy if exists enghub_guard_update on public.%I',tbl);
    execute format('drop policy if exists enghub_guard_delete on public.%I',tbl);
    execute format('create policy enghub_guard_insert on public.%I as restrictive for insert to authenticated with check ((select public.enghub_admin_write()))',tbl);
    execute format('create policy enghub_guard_update on public.%I as restrictive for update to authenticated using ((select public.enghub_admin_write())) with check ((select public.enghub_admin_write()))',tbl);
    execute format('create policy enghub_guard_delete on public.%I as restrictive for delete to authenticated using ((select public.enghub_admin_write()))',tbl);
  end loop;
end;
$$;
drop policy if exists "Public upload materials bucket" on storage.objects;
drop policy if exists "Public delete materials bucket" on storage.objects;
drop policy if exists enghub_file_admin on storage.objects;
create policy enghub_file_admin on storage.objects for all to authenticated
  using (bucket_id='materials' and (select public.enghub_admin_write()))
  with check (bucket_id='materials' and (select public.enghub_admin_write()));
drop policy if exists enghub_file_insert on storage.objects;
drop policy if exists enghub_file_update on storage.objects;
drop policy if exists enghub_file_delete on storage.objects;
create policy enghub_file_insert on storage.objects as restrictive for insert to anon,authenticated
  with check (bucket_id<>'materials' or (select public.enghub_admin_write()));
create policy enghub_file_update on storage.objects as restrictive for update to anon,authenticated
  using (bucket_id<>'materials' or (select public.enghub_admin_write()))
  with check (bucket_id<>'materials' or (select public.enghub_admin_write()));
create policy enghub_file_delete on storage.objects as restrictive for delete to anon,authenticated
  using (bucket_id<>'materials' or (select public.enghub_admin_write()));
grant insert on public.enghub_admin_activity to service_role;
notify pgrst,'reload schema';
notify pgrst,'reload config';
commit;
