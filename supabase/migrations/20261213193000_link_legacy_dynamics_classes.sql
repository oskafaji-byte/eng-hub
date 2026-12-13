-- These two records retain the subject's label from before the catalog rename.
update public.weekly_classes as lesson
set subject_id = subject.id
from public.subjects as subject
where subject.id = '09c1925e-ff76-4fa8-8ab8-25756ae1ef87'
  and lesson.id in ('842527f3-2e7e-4e4c-8dc7-094e0fd065b3', 'cdb78b30-bdd5-44bc-b23d-bc3b42608ae8')
  and lesson.stage = 2
  and lesson.subject = 'الميكانيك الهندسي : الداينمك'
  and lesson.subject_id is null;
