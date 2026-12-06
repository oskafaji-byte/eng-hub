begin;

alter table public.weekly_classes
  add column exam_date date,
  drop constraint weekly_classes_kind_check,
  drop constraint weekly_classes_no_overlap,
  add constraint weekly_classes_kind_check check (
    (exam_date is null and kind in ('lecture', 'lab', 'tutorial')) or
    (exam_date is not null and kind = 'exam' and weekday = extract(dow from exam_date))
  ),
  add constraint weekly_classes_no_overlap exclude using gist (
    int4range(stage * 5 + weekday, stage * 5 + weekday + 1) with &&,
    int4range(extract(epoch from starts_at)::int, extract(epoch from ends_at)::int) with &&
  ) where (exam_date is null),
  add constraint weekly_classes_exam_no_overlap exclude using gist (
    int4range(stage::int, stage + 1) with &&,
    daterange(exam_date, exam_date, '[]') with &&,
    int4range(extract(epoch from starts_at)::int, extract(epoch from ends_at)::int) with &&
  ) where (exam_date is not null);

commit;
