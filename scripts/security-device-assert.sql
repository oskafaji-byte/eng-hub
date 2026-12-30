do $$
declare actor_id uuid:=gen_random_uuid(); sid uuid:=gen_random_uuid();
 endpoint text:='https://fcm.googleapis.com/fcm/send/'||repeat('x',64);
begin
 insert into auth.users values(actor_id,null,'{"enghub_role":"admin"}');
 insert into auth.sessions values(sid,actor_id,null);
 perform set_config('test.sid',sid::text,true);
 perform set_config('test.user',actor_id::text,true);
 perform set_config('test.admin','yes',true);
 if has_function_privilege('authenticated','public.enghub_security_signal(text)','execute') then raise exception 'signal exposed';end if;
 if not public.enghub_security_device(endpoint,'add') then raise exception 'registration';end if;
 if (select count(*) from public.enghub_security_signal('FILE_SURGE'))<>1 then raise exception 'dispatch';end if;
 if exists(select from public.enghub_security_signal('FILE_SURGE')) then raise exception 'duplicate';end if;
 update auth.users set raw_app_meta_data='{}';
 if exists(select from public.enghub_security_signal('JOIN_SURGE')) then raise exception 'stale role';end if;
 delete from auth.sessions;
 if exists(select from enghub_sessions.security_devices) then raise exception 'stale device';end if;
end $$;
rollback to security_fixture;
