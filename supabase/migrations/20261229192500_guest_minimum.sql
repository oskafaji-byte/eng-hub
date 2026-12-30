set local lock_timeout='3s';
revoke truncate,trigger,references on table public.platform_settings, public.announcements, public.subjects, public.materials, public.study_guides, public.weekly_classes, public.room_layouts, public.eve_platform_settings, public.eve_announcements, public.eve_subjects, public.eve_materials, public.eve_study_guides, public.eve_weekly_classes, public.eve_room_layouts from anon;
select enghub_sessions.check_protection();
