do $$
declare t text;
begin
 foreach t in array array['subjects','eve_subjects'] loop
   execute format('drop policy if exists "Public write subjects" on public.%I',t);
   execute format('revoke insert,update,delete,truncate,trigger,references on public.%I from public,anon,authenticated',t);
   execute format('grant insert,update,delete on public.%I to authenticated',t);
   execute format('create policy admin_subject_changes on public.%I for all to authenticated using ((select public.enghub_admin_write())) with check ((select public.enghub_admin_write()))',t);
   if has_table_privilege('anon','public.'||t,'insert,update,delete,truncate') or
      not has_table_privilege('anon','public.'||t,'select') or
      not has_table_privilege('service_role','public.'||t,'update') or
      not has_function_privilege('authenticated','public.enghub_admin_write()','execute')
      then raise exception 'Subject privilege check failed'; end if;
 end loop;
end $$;
notify pgrst,'reload schema';
