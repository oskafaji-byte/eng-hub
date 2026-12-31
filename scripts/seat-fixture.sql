create table public.room_seats(student_name text,stage smallint,room text,row_number smallint,seat_number smallint,lookup_code uuid);
create table public.eve_room_seats(like public.room_seats);
insert into public.room_seats values('sample',1,'A',1,1,'00000000-0000-0000-0000-000000000001');
insert into public.eve_room_seats select * from public.room_seats;
