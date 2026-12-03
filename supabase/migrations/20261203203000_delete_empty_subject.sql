create or replace function public.delete_empty_subject(target_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  -- Block concurrent foreign-key references until the transaction ends.
  perform 1 from public.subjects where id = target_id for update;
  if not found then
    return;
  end if;

  if exists (select 1 from public.materials where subject_id = target_id) then
    raise exception 'Subject contains lectures' using errcode = '23503';
  end if;

  delete from public.subjects where id = target_id;
end;
$$;
