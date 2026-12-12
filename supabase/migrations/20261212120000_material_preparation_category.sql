begin;

alter table public.materials
  drop constraint if exists materials_category_check,
  add constraint materials_category_check
    check (category in ('lecture', 'lab', 'summary', 'assignment', 'exam', 'link', 'preparation'));

alter table public.platform_settings
  alter column active_categories set default '{lecture,lab,summary,assignment,exam,link,preparation}';

update public.platform_settings
set active_categories = array_append(active_categories, 'preparation')
where array_position(active_categories, 'preparation') is null;

commit;
