alter table public.invite_codes alter column code set default ('ENG-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,20)));
revoke select,update on public.invite_codes from public,anon,authenticated;
grant select(id,label,max_uses,uses_count,is_active,created_at,discussion_stage) on public.invite_codes to anon,authenticated;
grant update(is_active,uses_count) on public.invite_codes to authenticated;
do $$begin
if has_column_privilege('authenticated','public.invite_codes','code','select')
or has_column_privilege('anon','public.invite_codes','code','select')
or not has_column_privilege('service_role','public.invite_codes','code','select')
then raise exception 'Invitation access check failed'; end if;
end$$;
notify pgrst,'reload schema';
