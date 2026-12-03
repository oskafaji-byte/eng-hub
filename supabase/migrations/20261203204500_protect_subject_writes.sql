begin;

drop policy if exists "Public write subjects" on public.subjects;
revoke insert, update, delete, truncate on table public.subjects from public, anon, authenticated;
revoke execute on function public.delete_empty_subject(uuid) from public, anon, authenticated;
grant execute on function public.delete_empty_subject(uuid) to service_role;
grant select, insert, update, delete on table public.subjects to service_role;

commit;
