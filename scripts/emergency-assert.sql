do $$
declare
 test_actor uuid:=gen_random_uuid();
 archived uuid;
begin
 if has_function_privilege('authenticated','public.enghub_safety_action(text,uuid,uuid)','execute') then raise exception 'action exposed'; end if;
 perform set_config('test.admin','yes',true);
 insert into public.eve_subjects values(-4);
 delete from public.eve_subjects where id=-4;
 select item into strict archived from enghub_sessions.deleted_content where source_table='eve_subjects' and snapshot->>'id'='-4';
 perform public.enghub_safety_action('pause',null,test_actor);
 if not public.enghub_emergency_active() then raise exception 'pause';end if;
 begin
  insert into public.announcements values(-1);
  raise exception 'write allowed';
 exception when insufficient_privilege then null; end;
 begin
  delete from public.eve_materials;
  raise exception 'delete allowed';
 exception when insufficient_privilege then null; end;
 perform count(*) from public.subjects;
 perform public.enghub_safety_action('resume',null,test_actor);
 perform public.enghub_safety_action('restore',archived,test_actor);
 if not exists(select from public.eve_subjects where id=-4) then raise exception 'missing'; end if;
 if exists(select from enghub_sessions.deleted_content where item=archived) then raise exception 'duplicate';end if;
 perform set_config('test.admin','no',true);
end $$;
