alter table public.announcements
  add column expires_at timestamptz,
  add constraint announcements_expiration_after_creation
    check (expires_at > created_at);

create or replace function public.enghub_resend_notice(previous_id uuid, replacement_id uuid, sent_at timestamptz)
returns void language plpgsql set search_path = ''
as $$
declare
  previous public.announcements%rowtype;
begin
  delete from public.announcements where id = previous_id returning * into strict previous;
  if previous.expires_at <= now() then
    raise exception 'The announcement has expired';
  end if;
  insert into public.announcements (id, title, body, priority, stage, is_pinned, created_by, created_at, expires_at)
    values (replacement_id, previous.title, previous.body, previous.priority, previous.stage,
      previous.is_pinned, previous.created_by, sent_at, previous.expires_at);
end;
$$;
