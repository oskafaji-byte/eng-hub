create table public.notice_devices (
 id bigint generated always as identity primary key,
 endpoint text unique not null check(length(endpoint) between 40 and 1024),
 audience text not null check(audience in ('morning','evening')),
 level_no integer not null check(level_no between 1 and 6),
 owner_ref text not null,
 registered timestamptz not null default now()
);
create index notice_devices_owner on public.notice_devices(owner_ref);
create table public.notice_runs (
 audience text not null, notice uuid not null, cursor_id bigint not null default 0,
 started timestamptz not null default now(), primary key(audience,notice)
);
alter table public.notice_devices enable row level security;
alter table public.notice_runs enable row level security;
revoke all on public.notice_devices,public.notice_runs from public,anon,authenticated;
grant select,insert,update,delete on public.notice_devices,public.notice_runs to service_role;
grant usage on sequence public.notice_devices_id_seq to service_role;
create function public.notice_register(dest text, shift text, grade integer, member text)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if member like 'browser:%' and not exists(select 1 from public.enghub_presence where identity=member and last_seen>now()-interval '7 days') then return false; end if;
 perform pg_advisory_xact_lock(hashtext(member));
 delete from public.notice_devices where owner_ref=member and registered<now()-interval '90 days';
 if (select count(*) from public.notice_devices where owner_ref=member and endpoint<>dest)>=10 then return false; end if;
 insert into public.notice_devices(endpoint,audience,level_no,owner_ref) values(dest,shift,grade,member)
 on conflict(endpoint) do update set audience=excluded.audience,level_no=excluded.level_no,owner_ref=excluded.owner_ref,registered=now();
 return true;
end $$;
create function public.notice_batch(shift text, item uuid)
returns table(device bigint,dest text) language plpgsql security invoker set search_path='' as $$
declare grade integer; stamp timestamptz; pos bigint; rec record;
begin
 if shift='morning' then
 select stage,created_at into grade,stamp from public.announcements where id=item and (expires_at is null or expires_at>now());
 elsif shift='evening' then
 select stage,created_at into grade,stamp from public.eve_announcements where id=item and (expires_at is null or expires_at>now());
 else return; end if;
 if stamp is null or stamp<now()-interval '5 minutes' or stamp>now()+interval '1 minute' then return; end if;
 delete from public.notice_runs where started<now()-interval '1 day';
 delete from public.notice_devices where registered<now()-interval '90 days';
 insert into public.notice_runs(audience,notice) values(shift,item) on conflict do nothing;
 select cursor_id into pos from public.notice_runs where audience=shift and notice=item for update;
 for rec in select d.id,d.endpoint from public.notice_devices d left join public.enghub_presence p on p.identity=d.owner_ref
 where d.id>pos and d.audience=shift and (grade is null or d.level_no=grade)
 and d.registered<=stamp and (d.owner_ref like 'account:%' or p.last_seen>now()-interval '7 days')
 order by d.id limit 30 loop
   device:=rec.id; dest:=rec.endpoint; pos:=rec.id; return next;
 end loop;
 update public.notice_runs set cursor_id=pos where audience=shift and notice=item;
end $$;
revoke all on function public.notice_register(text,text,integer,text), public.notice_batch(text,uuid) from public,anon,authenticated;
grant execute on function public.notice_register(text,text,integer,text), public.notice_batch(text,uuid) to service_role;
create function public.notice_remove(dest text) returns boolean language sql security invoker set search_path='' as $$
 with gone as (delete from public.notice_devices where endpoint=dest returning id) select exists(select from gone)
$$;
revoke all on function public.notice_remove(text) from public,anon,authenticated;
grant execute on function public.notice_remove(text) to service_role;
