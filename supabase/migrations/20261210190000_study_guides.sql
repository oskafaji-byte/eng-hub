create function public.enghub_valid_study_question(question jsonb)
returns boolean
language sql immutable
set search_path = ''
as $$
  select case when jsonb_typeof(question->'choices') = 'array' then coalesce(
    jsonb_typeof(question->'prompt') = 'string'
    and length(btrim(question->>'prompt')) between 1 and 800
    and jsonb_array_length(question->'choices') = 3
    and jsonb_typeof(question->'answer') = 'number'
    and question->>'answer' in ('0', '1', '2')
    and (
      select count(distinct btrim(choice #>> '{}')) = 3
      from jsonb_array_elements(question->'choices') as options(choice)
      where jsonb_typeof(choice) = 'string' and length(btrim(choice #>> '{}')) between 1 and 240
    ), false) else false end
$$;

create function public.enghub_can_edit_study_guide(target_stage smallint)
returns boolean
language sql stable
set search_path = ''
as $$
  select coalesce(
    auth.jwt()->'app_metadata'->>'enghub_temporary_password' is distinct from 'true'
    and (
      auth.jwt()->'app_metadata'->>'enghub_role' = 'admin'
      or (
        auth.jwt()->'app_metadata'->>'enghub_role' = 'teacher'
        and auth.jwt()->'app_metadata'->>'enghub_stage' = target_stage::text
      )
    ), false
  )
$$;

create table public.study_guides (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.weekly_classes(id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 120),
  material_id uuid not null references public.materials(id) on delete cascade,
  source_url text not null,
  source_page integer not null check (source_page between 1 and 10000),
  question jsonb not null check (public.enghub_valid_study_question(question)),
  retry jsonb not null check (public.enghub_valid_study_question(retry)),
  feedback text not null check (length(btrim(feedback)) between 1 and 800),
  revision uuid not null default gen_random_uuid()
);
create index study_guides_lesson_id_idx on public.study_guides (lesson_id);

create function public.enghub_study_guide_source()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  select file_url into new.source_url
  from public.materials
  where id = new.material_id and file_type = 'pdf' and file_url ~* '^https?://';
  if not found then
    raise exception 'Study guides require a published PDF';
  end if;
  if tg_op = 'UPDATE' then new.revision := gen_random_uuid(); end if;
  return new;
end;
$$;
create trigger study_guide_source before insert or update on public.study_guides
for each row execute function public.enghub_study_guide_source();

alter table public.study_guides enable row level security;
revoke all on public.study_guides from public, anon, authenticated;
grant select on public.study_guides to anon, authenticated;
grant insert, update, delete on public.study_guides to authenticated;
create policy study_guides_read on public.study_guides for select using (true);
create policy study_guides_edit on public.study_guides for all to authenticated
using (exists (
  select 1 from public.weekly_classes as lesson where lesson.id = lesson_id
    and public.enghub_can_edit_study_guide(lesson.stage)
))
with check (exists (
  select 1 from public.weekly_classes as lesson where lesson.id = lesson_id
    and public.enghub_can_edit_study_guide(lesson.stage)
));

create table public.study_attempts (
  guide_id uuid not null references public.study_guides(id) on delete cascade,
  guide_revision uuid not null,
  respondent text not null,
  retry boolean not null,
  answer integer not null check (answer between 0 and 2),
  primary key (guide_id, guide_revision, respondent, retry)
);
alter table public.study_attempts enable row level security;
revoke all on public.study_attempts from public, anon, authenticated;

create function public.enghub_record_study_attempt(target_guide uuid, target_revision uuid, device uuid, choice integer, is_retry boolean)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  respondent_key text;
begin
  if device is null or choice is null or choice not between 0 and 2 or is_retry is null then return; end if;
  respondent_key := md5(target_guide::text || device::text);
  if is_retry and not exists (
    select 1 from public.study_attempts where guide_id = target_guide and guide_revision = target_revision
      and respondent = respondent_key and not retry
  ) then return; end if;
  insert into public.study_attempts (guide_id, guide_revision, respondent, retry, answer)
  select id, revision, respondent_key, is_retry, choice from public.study_guides
  where id = target_guide and revision = target_revision
  on conflict do nothing;
end;
$$;
revoke execute on function public.enghub_record_study_attempt(uuid, uuid, uuid, integer, boolean) from public;
grant execute on function public.enghub_record_study_attempt(uuid, uuid, uuid, integer, boolean) to anon, authenticated;

create function public.enghub_study_results(target_guide uuid)
returns table (retry boolean, answer integer, attempts bigint)
language sql stable security definer
set search_path = ''
as $$
  select a.retry, a.answer, count(*) from public.study_attempts a
    join public.study_guides g on g.id = a.guide_id and g.revision = a.guide_revision
    join public.weekly_classes l on l.id = g.lesson_id
  where g.id = target_guide and public.enghub_can_edit_study_guide(l.stage)
    and (select count(*) from public.study_attempts b
      where b.guide_id = a.guide_id and b.guide_revision = a.guide_revision and b.retry = a.retry) >= 5
  group by a.retry, a.answer
  order by a.retry, a.answer
$$;
revoke execute on function public.enghub_study_results(uuid) from public;
grant execute on function public.enghub_study_results(uuid) to authenticated;
