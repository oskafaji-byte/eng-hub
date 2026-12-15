create function public.enghub_program_chat_unread(device uuid, since timestamptz[])
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  access jsonb := public.enghub_discussion_channels(device);
  viewer uuid;
begin
  if access is null or not coalesce((access->>'notifications')::boolean, false)
     or array_length(since, 1) is distinct from 7 then
    return '{}'::jsonb;
  end if;
  select actor into viewer from public.enghub_discussion_actor(device);
  return (
    select coalesce(jsonb_object_agg(counts.stage, counts.total), '{}'::jsonb)
    from (
      select t.stage, count(*) as total
      from public.discussion_threads t
      join public.discussion_posts root on root.id = t.id and not root.hidden
      join public.discussion_posts p on p.thread_id = t.id
      where t.material_id is null and not p.hidden and p.actor is distinct from viewer
        and p.created_at > since[t.stage + 1]
        and ((t.stage = 0 and (access->>'general')::boolean)
          or (access->'stages') @> jsonb_build_array(t.stage))
      group by t.stage
    ) counts
  );
end;
$$;
revoke all on function public.enghub_program_chat_unread(uuid, timestamptz[]) from public;
grant execute on function public.enghub_program_chat_unread(uuid, timestamptz[]) to anon, authenticated;
