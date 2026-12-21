set local lock_timeout='3s';
create table public.enghub_device_labels(
 owner_id uuid not null references auth.users(id) on delete cascade,
 browser_key uuid not null, nickname text not null default '' check(length(nickname)<=40),
 trusted boolean not null default false, primary key(owner_id,browser_key));
create table public.enghub_session_devices(
 session_id uuid primary key references auth.sessions(id) on delete cascade,
 owner_id uuid not null references auth.users(id) on delete cascade,
 browser_key uuid not null, registered boolean not null default false,
 last_contact timestamptz, place text check(length(place)<=120));
alter table public.enghub_device_labels enable row level security;
alter table public.enghub_session_devices enable row level security;
revoke all on public.enghub_device_labels,public.enghub_session_devices from public,anon,authenticated;

create function public.enghub_device_sessions(browser_id uuid,approx_place text default null)
returns table(sid uuid,started timestamptz,last_seen timestamptz,device text,is_current boolean,
 device_kind text,browser text,nickname text,trusted boolean,last_contact timestamptz,place text)
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); active_id uuid; existing public.enghub_session_devices%rowtype;
begin
 select m.sid into active_id from public.enghub_my_sessions() m where m.is_current;
 if active_id is null or browser_id is null then return; end if;
 if length(approx_place)>120 or approx_place ~ '[[:cntrl:]]' then raise exception 'Invalid region'; end if;
 select * into existing from public.enghub_session_devices d where d.session_id=active_id and d.owner_id=me for update;
 if found and not existing.registered then
   insert into public.enghub_device_labels(owner_id,browser_key,nickname,trusted)
    select me,browser_id,l.nickname,l.trusted from public.enghub_device_labels l
    where l.owner_id=me and l.browser_key=existing.browser_key on conflict do nothing;
   delete from public.enghub_device_labels l where l.owner_id=me and l.browser_key=existing.browser_key and l.browser_key<>browser_id;
 end if;
 insert into public.enghub_session_devices as d(session_id,owner_id,browser_key,registered,last_contact,place)
 values(active_id,me,browser_id,true,now(),nullif(btrim(approx_place),''))
 on conflict(session_id) do update set registered=true,last_contact=now(),place=excluded.place,
 browser_key=case when d.registered then d.browser_key else excluded.browser_key end where d.owner_id=me;
 return query
 select m.sid,m.started,m.last_seen,m.device,m.is_current,
 case when u.ua ~* 'ipad|tablet' or (u.ua ~* 'android' and u.ua !~* 'mobile') then 'tablet'
 when u.ua ~* 'mobile|iphone|ipod' then 'phone'
 when u.ua ~* 'windows|macintosh|linux|cros' then 'desktop' else 'unknown' end,
 coalesce((select b.title||' '||substring(u.ua from b.rx)
    from (values (1,'Edge','(?:EdgA|EdgiOS|Edg|Edge)/([0-9.]+)'),
      (2,'Samsung Internet','SamsungBrowser/([0-9.]+)'),(3,'Opera','(?:OPR|OPiOS)/([0-9.]+)'),
      (4,'Firefox','(?:Firefox|FxiOS)/([0-9.]+)'),(5,'Chrome','(?:Chrome|CriOS)/([0-9.]+)'),
      (6,'Safari','Version/([0-9.]+).*Safari/')) b(ord,title,rx)
    where u.ua ~ b.rx order by b.ord limit 1),''),
 coalesce(l.nickname,''),coalesce(l.trusted,false),d.last_contact,d.place
 from public.enghub_my_sessions() m
 join auth.sessions a on a.id=m.sid and a.user_id=me
 cross join lateral (select left(a.user_agent,1024) ua) u
 left join public.enghub_session_devices d on d.session_id=m.sid and d.owner_id=me
 left join public.enghub_device_labels l on l.owner_id=me and l.browser_key=d.browser_key
 order by m.is_current desc,m.started desc;
end;
$$;
create function public.enghub_label_device(target uuid,label_text text,mark_trusted boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); k uuid;
begin
 if not exists(select from public.enghub_my_sessions() m where m.sid=target) then return false; end if;
 if label_text is null or char_length(label_text)>40 or label_text ~ '[[:cntrl:]]' or mark_trusted is null then return false; end if;
 insert into public.enghub_session_devices(session_id,owner_id,browser_key)
 values(target,me,gen_random_uuid()) on conflict do nothing;
 select d.browser_key into strict k from public.enghub_session_devices d where d.session_id=target and d.owner_id=me for update;
 insert into public.enghub_device_labels(owner_id,browser_key,nickname,trusted)
 values(me,k,btrim(label_text),mark_trusted)
 on conflict(owner_id,browser_key) do update set nickname=excluded.nickname,trusted=excluded.trusted;
 return true;
end;
$$;
revoke all on function public.enghub_device_sessions(uuid,text),public.enghub_label_device(uuid,text,boolean) from public,anon;
grant execute on function public.enghub_device_sessions(uuid,text),public.enghub_label_device(uuid,text,boolean) to authenticated;
notify pgrst,'reload schema';
