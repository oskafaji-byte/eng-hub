begin;

-- Layouts contain room names and dimensions. Assignments are stored separately.
grant select (room, room_key, row_count, column_count) on public.room_layouts to anon;
create policy room_layouts_read on public.room_layouts
  for select to anon, authenticated using (true);

commit;
