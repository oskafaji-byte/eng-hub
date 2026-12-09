begin;

create table public.room_layouts (
  room text not null check (length(btrim(room)) between 1 and 80),
  room_key text generated always as (lower(btrim(room))) stored primary key,
  row_count smallint not null check (row_count between 1 and 99),
  column_count smallint not null check (column_count between 1 and 99)
);

insert into public.room_layouts(room, row_count, column_count)
  select min(btrim(room)), max(row_number), max(seat_number)
  from public.room_seats group by lower(btrim(room));

alter table public.room_seats add column room_key text generated always as (lower(btrim(room))) stored;
alter table public.room_seats add constraint room_seats_layout_fk foreign key (room_key) references public.room_layouts(room_key);
create index room_seats_layout_idx on public.room_seats (room_key);

create function public.enghub_check_seat_bounds() returns trigger
language plpgsql set search_path = '' as $$
declare layout public.room_layouts;
begin
  select * into layout from public.room_layouts
  where room_key = lower(btrim(new.room)) for share;
  if not found or new.row_number > layout.row_count or new.seat_number > layout.column_count then
    raise exception 'Seat outside room layout' using errcode = '23514';
  end if;
  return new;
end;
$$;

create function public.enghub_check_layout_bounds() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from public.room_seats where room_key = old.room_key
    and (row_number > new.row_count or seat_number > new.column_count)) then
    raise exception 'Room layout excludes assigned seats' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke all on function public.enghub_check_seat_bounds(), public.enghub_check_layout_bounds() from public;
create trigger room_seats_check_bounds before insert or update of room, row_number, seat_number on public.room_seats
  for each row execute function public.enghub_check_seat_bounds();
create trigger room_layouts_check_bounds before update of row_count, column_count on public.room_layouts
  for each row execute function public.enghub_check_layout_bounds();

alter table public.room_layouts enable row level security;
revoke all on public.room_layouts from public, anon, authenticated;
grant select, insert on public.room_layouts to authenticated;
grant update (row_count, column_count) on public.room_layouts to authenticated;
create policy room_layouts_admin on public.room_layouts for all to authenticated
  using (public.enghub_can_manage_planning()) with check (public.enghub_can_manage_planning());

commit;
