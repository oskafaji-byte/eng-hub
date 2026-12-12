alter table public.announcements
  drop constraint if exists announcements_priority_check,
  add constraint announcements_priority_check
    check (priority in ('general', 'urgent', 'exam', 'schedule', 'rooms', 'preparation'));
