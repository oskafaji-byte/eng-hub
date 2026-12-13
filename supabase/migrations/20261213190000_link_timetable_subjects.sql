begin;

alter table public.weekly_classes
  add column subject_id uuid references public.subjects(id) on delete restrict;
create index weekly_classes_subject_id_idx on public.weekly_classes (subject_id);

-- Linking existing rows does not change any field used in the conflict check.
drop trigger if exists weekly_classes_check_conflicts on public.weekly_classes;
create trigger weekly_classes_check_conflicts
  before insert or update of weekday, exam_date, room, instructor, starts_at, ends_at on public.weekly_classes
  for each row execute function public.enghub_check_weekly_class_conflicts();

create function public.enghub_timetable_subject_match(class_stage integer, class_name text)
returns uuid language sql stable set search_path = '' as $$
  select case when count(*) = 1 then (array_agg(s.id))[1] end
  from public.subjects s
  where s.stage = class_stage and exists (
    select 1 from unnest(array[s.name_ar, s.name_en, s.code]) as aliases(value)
    where lower(btrim(regexp_replace(normalize(value, NFKC), '[[:space:]]+', ' ', 'g'))) =
      lower(btrim(regexp_replace(normalize(class_name, NFKC), '[[:space:]]+', ' ', 'g')))
  );
$$;
revoke all on function public.enghub_timetable_subject_match(integer, text) from public;

update public.weekly_classes
  set subject_id = public.enghub_timetable_subject_match(stage, subject)
  where public.enghub_timetable_subject_match(stage, subject) is not null;

create function public.enghub_link_timetable_subject()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.subject is not distinct from old.subject and new.stage = old.stage then
      return new;
    end if;
  end if;
  new.subject_id := public.enghub_timetable_subject_match(new.stage, new.subject);
  return new;
end;
$$;
revoke all on function public.enghub_link_timetable_subject() from public;
create trigger weekly_classes_link_subject
  before insert or update of stage, subject on public.weekly_classes
  for each row execute function public.enghub_link_timetable_subject();

create function public.enghub_link_new_catalog_subject()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.weekly_classes as w set subject_id = new.id
    where w.subject_id is null and w.stage = new.stage
      and public.enghub_timetable_subject_match(w.stage, w.subject) = new.id;
  return new;
end;
$$;
revoke all on function public.enghub_link_new_catalog_subject() from public;
create trigger subjects_link_timetable
  after insert or update of stage, code, name_ar, name_en on public.subjects
  for each row execute function public.enghub_link_new_catalog_subject();

notify pgrst, 'reload schema';
commit;
