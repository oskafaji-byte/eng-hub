-- One stage-scoped question per round. Never expose the answer table through REST.
create schema if not exists enghub_learning;
revoke all on schema enghub_learning from public, anon, authenticated;
create table enghub_learning.rounds (
  code text primary key default upper(left(replace(gen_random_uuid()::text,'-',''),8)),
  stage int not null check(stage between 1 and 6), host uuid not null,
  prompt text not null, choices jsonb not null, solution int not null,
  created_at timestamptz not null default now(), ends timestamptz not null default now()+interval '10 minutes'
);
create table enghub_learning.votes (
  room text references enghub_learning.rounds on delete cascade,
  participant uuid not null, choice int not null, primary key(room,participant)
);
alter table enghub_learning.rounds enable row level security;
alter table enghub_learning.votes enable row level security;
revoke all on all tables in schema enghub_learning from public,anon,authenticated;

create function public.enghub_quiz(device uuid, target integer, action_name text, data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  person record;
  room_row enghub_learning.rounds%rowtype;
  options jsonb := data->'choices';
  answer int;
  ended boolean;
  counts jsonb;
begin
  select * into person from public.enghub_discussion_actor(device);
  if person.actor is null or target is null or target not between 1 and 6
    or (person.role is distinct from 'admin' and person.stage is distinct from target)
    or not exists(select 1 from public.discussion_settings where id=2 and mode='active' and stage_channel and target=any(stages))
    or exists(select 1 from public.discussion_mutes where actor=person.actor and scope=2 and until_at>now())
    then raise exception 'quiz_unavailable'; end if;
  if action_name='create' then
    if person.role is null or person.role not in ('teacher','admin','chapter_representative')
      or coalesce(length(btrim(data->>'prompt')),0) not between 1 and 500
      or jsonb_typeof(options) is distinct from 'array' or jsonb_array_length(options) not between 2 and 4
      or exists(select 1 from jsonb_array_elements(options) x where jsonb_typeof(x)<>'string' or length(btrim(x#>>'{}')) not between 1 and 150)
      or (select count(distinct lower(btrim(x))) from jsonb_array_elements_text(options) x)<>jsonb_array_length(options)
      or coalesce((data->>'solution')::int,-1) not between 0 and jsonb_array_length(options)-1
      then raise exception 'quiz_invalid'; end if;
    perform pg_advisory_xact_lock(hashtextextended(person.actor::text,83));
    if exists(select 1 from enghub_learning.rounds where host=person.actor and ends>now() and stage=target)
      then raise exception 'quiz_active'; end if;
    delete from enghub_learning.rounds where ends<now()-interval '24 hours';
    insert into enghub_learning.rounds(stage,host,prompt,choices,solution)
      values(target,person.actor,btrim(data->>'prompt'),options,(data->>'solution')::int) returning * into room_row;
  else
    select * into room_row from enghub_learning.rounds where code=upper(data->>'code') and stage=target and ends>now()-interval '24 hours' for update;
    if not found then raise exception 'quiz_not_found'; end if;
    if action_name='close' and room_row.host=person.actor then
      update enghub_learning.rounds set ends=least(ends,clock_timestamp()) where code=room_row.code returning * into room_row;
    elsif action_name='vote' and room_row.host<>person.actor and room_row.ends>clock_timestamp()
      and (data->>'choice')::int between 0 and jsonb_array_length(room_row.choices)-1 then
      insert into enghub_learning.votes values(room_row.code,person.actor,(data->>'choice')::int) on conflict do nothing;
    elsif action_name is distinct from 'read' then raise exception 'quiz_unavailable'; end if;
  end if;
  ended:=room_row.ends<=clock_timestamp();
  select choice into answer from enghub_learning.votes where room=room_row.code and participant=person.actor;
  if ended or person.actor=room_row.host then
    select jsonb_object_agg(i,(select count(*) from enghub_learning.votes where room=room_row.code and choice=i))
      into counts from generate_series(0,jsonb_array_length(room_row.choices)-1) i;
  end if;
  return jsonb_build_object('code',room_row.code,'host',room_row.host=person.actor,'prompt',room_row.prompt,
    'choices',room_row.choices,'ends',room_row.ends,'ended',ended,'answer',answer,'counts',counts,
    'solution',case when ended or person.actor=room_row.host then room_row.solution end);
end $$;
revoke all on function public.enghub_quiz(uuid,integer,text,jsonb) from public;
grant execute on function public.enghub_quiz(uuid,integer,text,jsonb) to anon,authenticated;
notify pgrst,'reload schema';
