begin;

alter table public.study_guides
  add column position integer,
  add column legacy_source uuid,
  add column legacy_revision uuid;

-- Move old follow-ups into independent rows while keeping the original question
-- revisions and PDF references. The browser can still find both saved answers.
alter table public.study_guides disable trigger study_guide_source;

with ordered as (
  select id,
    sum(case when retry is null then 1 else 2 end)
      over (partition by lesson_id order by id rows unbounded preceding)
    - case when retry is null then 0 else 1 end as position
  from public.study_guides
)
update public.study_guides g set position = ordered.position
from ordered where ordered.id = g.id;

insert into public.study_guides (
  lesson_id, title, material_id, source_url, source_page,
  question, feedback, revision, position, legacy_source, legacy_revision
)
select lesson_id, title, material_id, source_url, source_page,
  retry, feedback, revision, position + 1, id, revision
from public.study_guides
where retry is not null;

update public.study_guides set retry = null where retry is not null;
alter table public.study_guides enable trigger study_guide_source;

alter table public.study_guides
  alter column position set not null,
  add constraint study_guide_position_positive check (position > 0),
  add constraint study_guide_independent_question check (retry is null);

create unique index study_guides_lesson_position_idx on public.study_guides (lesson_id, position);

create function public.enghub_append_study_question()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.lesson_id::text, 8731));
  select coalesce(max(position), 0) + 1 into new.position
    from public.study_guides where lesson_id = new.lesson_id;
  return new;
end;
$$;

create trigger study_guide_position before insert on public.study_guides
for each row execute function public.enghub_append_study_question();

commit;
