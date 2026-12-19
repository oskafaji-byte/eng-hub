-- Run only on an empty throwaway database.
begin;
create role anon;
create role authenticated;
create table discussion_settings(id int,mode text,stage_channel boolean,stages int[]);
insert into discussion_settings values (2,'active',true,'{1,2}');
create table discussion_mutes(actor uuid,scope int,until_at timestamptz);
create function enghub_discussion_actor(device uuid) returns table(actor uuid,role text,stage int) language sql as $$
select device,case when device='00000000-0000-0000-0000-000000000001' then 'teacher' else 'student' end,1
$$;
\ir ../supabase/migrations/20261219171641_live_quiz.sql
set local role anon;
do $$
declare
  teacher uuid:='00000000-0000-0000-0000-000000000001';
  student uuid:=gen_random_uuid();
  input jsonb:='{"prompt":"2+2","choices":["3","4"],"solution":1}';
  room jsonb;
  reply jsonb;
begin
  begin
    perform enghub_quiz(student,1,'create',input);
    raise exception 'student created quiz';
  exception when raise_exception then if sqlerrm<>'quiz_invalid' then raise; end if; end;
  room:=enghub_quiz(teacher,1,'create',input);
  begin
    perform enghub_quiz(student,2,'read',room);
    raise exception 'wrong stage allowed';
  exception when raise_exception then if sqlerrm<>'quiz_unavailable' then raise; end if; end;
  reply:=enghub_quiz(student,1,'vote',room||'{"choice":1}'::jsonb);
  assert reply->>'solution' is null and reply->>'counts' is null;
  reply:=enghub_quiz(student,1,'vote',room||'{"choice":0}'::jsonb);
  assert reply->>'answer'='1';
  reply:=enghub_quiz(teacher,1,'close',room);
  assert reply->'counts'->>'1'='1';
  reply:=enghub_quiz(student,1,'read',room);
  assert reply->>'solution'='1' and reply->>'ended'='true';
end $$;
rollback;
