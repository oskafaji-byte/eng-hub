begin;

-- 1. Extend platform_settings with admin-controlled timetable days & transpose mode
alter table public.platform_settings
  add column if not exists timetable_days int[] not null default '{0,1,2,3,4}',
  add column if not exists timetable_transposed boolean not null default false;

-- 2. Support all 7 days of the week (0 = Sunday .. 6 = Saturday) and fix stage*7 range
alter table public.weekly_classes
  drop constraint if exists weekly_classes_weekday_check,
  add constraint weekly_classes_weekday_check check (weekday between 0 and 6),
  drop constraint if exists weekly_classes_no_overlap,
  add constraint weekly_classes_no_overlap exclude using gist (
    int4range(stage * 7 + weekday, stage * 7 + weekday + 1) with &&,
    int4range(extract(epoch from starts_at)::int, extract(epoch from ends_at)::int) with &&
  ) where (exam_date is null);

-- 3. Prevent room and instructor time-range conflicts across all stages
create or replace function public.enghub_check_weekly_class_conflicts()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  norm_room text := lower(btrim(coalesce(new.room, '')));
  norm_instructor text := lower(btrim(coalesce(new.instructor, '')));
  conflict_record record;
begin
  if norm_room <> '' then
    for conflict_record in
      select id, stage, subject, starts_at, ends_at
      from public.weekly_classes w
      where w.id is distinct from new.id
        and lower(btrim(w.room)) = norm_room
        and (
          (new.exam_date is null and w.exam_date is null and w.weekday = new.weekday)
          or (new.exam_date is not null and w.exam_date = new.exam_date)
        )
        and w.starts_at < new.ends_at
        and w.ends_at > new.starts_at
      limit 1
    loop
      raise exception 'ROOM_CONFLICT: Room % is already booked for % (stage %, % - %)',
        new.room, conflict_record.subject, conflict_record.stage, conflict_record.starts_at, conflict_record.ends_at
        using errcode = '23P01';
    end loop;
  end if;

  if norm_instructor <> '' then
    for conflict_record in
      select id, stage, subject, starts_at, ends_at
      from public.weekly_classes w
      where w.id is distinct from new.id
        and lower(btrim(w.instructor)) = norm_instructor
        and (
          (new.exam_date is null and w.exam_date is null and w.weekday = new.weekday)
          or (new.exam_date is not null and w.exam_date = new.exam_date)
        )
        and w.starts_at < new.ends_at
        and w.ends_at > new.starts_at
      limit 1
    loop
      raise exception 'INSTRUCTOR_CONFLICT: Instructor % is already teaching % (stage %, % - %)',
        new.instructor, conflict_record.subject, conflict_record.stage, conflict_record.starts_at, conflict_record.ends_at
        using errcode = '23P01';
    end loop;
  end if;

  return new;
end;
$$;

drop trigger if exists weekly_classes_check_conflicts on public.weekly_classes;
create trigger weekly_classes_check_conflicts
  before insert or update on public.weekly_classes
  for each row execute function public.enghub_check_weekly_class_conflicts();

notify pgrst, 'reload schema';

commit;
