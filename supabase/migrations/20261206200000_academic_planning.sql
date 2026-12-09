begin;

alter table public.announcements drop constraint if exists announcements_priority_check;
alter table public.announcements add constraint announcements_priority_check
  check (priority in ('general', 'urgent', 'exam', 'schedule', 'rooms'));

create function public.enghub_can_manage_planning() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.users where id = auth.uid()
    and raw_app_meta_data->>'enghub_role' = 'admin'
    and raw_app_meta_data->>'enghub_temporary_password' is distinct from 'true');
$$;
revoke all on function public.enghub_can_manage_planning() from public;
grant execute on function public.enghub_can_manage_planning() to authenticated;

create table public.weekly_classes (
  id uuid primary key default gen_random_uuid(),
  stage smallint not null check (stage between 1 and 6),
  weekday smallint not null check (weekday between 0 and 4),
  subject text not null check (length(btrim(subject)) between 1 and 120),
  instructor text not null default '' check (length(instructor) <= 120),
  room text not null default '' check (length(room) <= 80),
  kind text not null check (kind in ('lecture', 'lab', 'tutorial')),
  starts_at time not null,
  ends_at time not null check (ends_at > starts_at),
  constraint weekly_classes_no_overlap exclude using gist (
    int4range(stage * 5 + weekday, stage * 5 + weekday + 1) with &&,
    int4range(extract(epoch from starts_at)::int, extract(epoch from ends_at)::int) with &&
  )
);

create table public.room_seats (
  id uuid primary key default gen_random_uuid(),
  lookup_code uuid not null unique default gen_random_uuid(),
  student_name text not null check (length(btrim(student_name)) between 1 and 120),
  stage smallint not null check (stage between 1 and 6),
  room text not null check (length(btrim(room)) between 1 and 80),
  row_number smallint not null check (row_number between 1 and 99),
  seat_number smallint not null check (seat_number between 1 and 99)
);
create unique index room_seats_unique_position on public.room_seats
  (lower(btrim(room)), row_number, seat_number);

create function public.enghub_rotate_seat_code() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.student_name is distinct from old.student_name or new.stage is distinct from old.stage then
    new.lookup_code := pg_catalog.gen_random_uuid();
  end if;
  return new;
end;
$$;
revoke all on function public.enghub_rotate_seat_code() from public;
create trigger room_seats_rotate_code before update of student_name, stage on public.room_seats
  for each row execute function public.enghub_rotate_seat_code();

alter table public.weekly_classes enable row level security;
alter table public.room_seats enable row level security;
revoke all on public.weekly_classes, public.room_seats from public, anon, authenticated;
grant select on public.weekly_classes to anon, authenticated;
grant insert, update, delete on public.weekly_classes to authenticated;
grant select, insert, update, delete on public.room_seats to authenticated;
create policy weekly_classes_read on public.weekly_classes for select using (true);
create policy weekly_classes_admin on public.weekly_classes for all to authenticated
  using (public.enghub_can_manage_planning()) with check (public.enghub_can_manage_planning());
create policy room_seats_admin on public.room_seats for all to authenticated
  using (public.enghub_can_manage_planning()) with check (public.enghub_can_manage_planning());

create function public.enghub_find_room_seat(seat_code uuid)
returns table (student_name text, stage smallint, room text, row_number smallint, seat_number smallint)
language sql stable security definer set search_path = '' as $$
  select s.student_name, s.stage, s.room, s.row_number, s.seat_number
  from public.room_seats s where s.lookup_code = seat_code;
$$;
revoke all on function public.enghub_find_room_seat(uuid) from public;
grant execute on function public.enghub_find_room_seat(uuid) to anon, authenticated;

commit;
