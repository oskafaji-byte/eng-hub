create policy topic_files_private on storage.objects as restrictive for all to anon,authenticated
using (bucket_id <> 'topic-files') with check (bucket_id <> 'topic-files');
alter table public.topic_messages add column file_key uuid unique, add column file_name text, add column file_size bigint;
create or replace function public.enghub_topics(device uuid, level_id integer, op text, args jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 who record; cfg record; manager boolean; writable boolean;
 room public.study_topics; rid uuid:=(args->>'room')::uuid;
 days int:=(args->>'days')::int; ending timestamptz;
 ref uuid:=(args->>'material')::uuid; parent_id uuid:=(args->>'parent')::uuid;
 fid uuid:=(args->>'file_key')::uuid; bytes bigint; photo bytea; result jsonb;
begin
 if (public.enghub_discussion_channels(device)->'stages' @> jsonb_build_array(level_id)) is not true then
   raise exception 'discussion_unavailable' using errcode='42501';
 end if;
 select * into strict who from public.enghub_discussion_actor(device);
 select * into strict cfg from public.discussion_settings where id=2;
 manager:=coalesce(who.role='admin' and public.enghub_admin_write(),false);
 writable:=cfg.mode='active' and not exists(select from public.discussion_mutes where scope=2 and actor=who.actor and until_at>now());
 if days is not null and days not between 1 and 365 then raise exception 'invalid_duration'; end if;
 ending:=now()+make_interval(days=>days);
 if op='list' then
   select coalesce(jsonb_agg(to_jsonb(t)||jsonb_build_object('archived',coalesce(t.expires<=now(),false),
    'total',(select count(*) from public.topic_messages where topic=t.id)) order by t.created desc),'[]') into result
    from public.study_topics t where stage=level_id;
   return jsonb_build_object('admin',manager,'rooms',result);
 end if;
 if op='create' and manager then
   insert into public.study_topics(stage,subject,title,description,locked,expires)
    select level_id,id,btrim(args->>'title'),coalesce(args->>'description',''),(args->>'locked')::boolean,ending
    from public.subjects where id=(args->>'subject')::uuid and stage=level_id returning id into strict rid;
   return to_jsonb(rid);
 end if;
 select * into strict room from public.study_topics where id=rid and stage=level_id for share;
 if op='download' then
   return (select to_jsonb(file_key) from public.topic_messages where topic=rid and id=(args->>'id')::uuid);
 end if;
 if op='file_check' then
   if not writable or room.locked or room.expires<=now() or cfg.attachment_kb=0 then raise exception 'discussion_unavailable'; end if;
   if (select coalesce(sum((metadata->>'size')::bigint),0) from storage.objects) + 20971520 > 950000000 then raise exception 'storage_full'; end if;
   return 'true'::jsonb;
 end if;
 if op='read' then
   select coalesce(jsonb_agg(to_jsonb(m) order by m.featured desc,m.created desc),'[]') into result from (
    select id,author,body,kind,created,featured,file_name,file_size,material,parent,picture is not null as image
    from public.topic_messages where topic=rid order by featured desc,created desc limit 51 offset greatest(0,(args->>'offset')::int)
   ) m;
   return jsonb_build_object('admin',manager,'room',to_jsonb(room)||jsonb_build_object('archived',coalesce(room.expires<=now(),false)),
    'posts',result,'kb',cfg.attachment_kb,'write',writable and not room.locked and (room.expires is null or room.expires>now()));
 elsif op='image' then
   return (select to_jsonb(encode(picture,'base64')) from public.topic_messages where topic=rid and id=(args->>'id')::uuid);
 elsif op='post' and writable and not room.locked and (room.expires is null or room.expires>now()) then
   perform pg_advisory_xact_lock(hashtextextended(who.actor::text,12));
   if exists(select from public.topic_messages where actor=who.actor and created>now()-make_interval(secs=>cfg.posting_gap)) then raise exception 'discussion_slow_down'; end if;
   if parent_id is not null and not exists(select from public.topic_messages where topic=rid and id=parent_id) then raise exception 'invalid_reply'; end if;
   if ref is not null and not exists(select from public.materials where id=ref and subject_id=room.subject) then raise exception 'invalid_material'; end if;
   if args->>'image' is not null then
    if length(args->>'image')>4*ceil(cfg.attachment_kb*1024.0/3) then raise exception 'discussion_image_limit'; end if;
    photo:=decode(args->>'image','base64');
    if octet_length(photo)>cfg.attachment_kb*1024 or substring(photo from 1 for 3)<>decode('ffd8ff','hex') then raise exception 'discussion_image_limit'; end if;
   end if;
   if fid is not null then
    if cfg.attachment_kb=0 or coalesce(length(args->>'file_name'),0) not between 1 and 180 then raise exception 'invalid_file'; end if;
    select (metadata->>'size')::bigint into strict bytes from storage.objects
     where bucket_id='topic-files' and name='day_'||rid::text||'/'||fid::text;
    if bytes is null or bytes not between 1 and 20971520 then raise exception 'invalid_file'; end if;
   end if;
   insert into public.topic_messages(topic,actor,author,kind,body,parent,material,picture,file_key,file_name,file_size)
    values(rid,who.actor,who.name,case when parent_id is null then args->>'kind' else 'reply' end,btrim(args->>'body'),parent_id,ref,photo,fid,case when fid is not null then args->>'file_name' end,bytes);
 elsif manager and op='feature' then
   update public.topic_messages set featured=not featured where topic=rid and id=(args->>'id')::uuid;
 elsif manager and op in ('lock','unlock','archive','reopen') then
   update public.study_topics set locked=case when op='archive' then locked else op='lock' end,
    expires=case when op='archive' then now() when op='reopen' then ending else expires end where id=rid;
 else raise exception 'discussion_unavailable' using errcode='42501';
 end if;
 return 'true'::jsonb;
end $$;
alter table public.eve_topic_messages add column file_key uuid unique, add column file_name text, add column file_size bigint;
create or replace function public.eve_enghub_topics(device uuid, level_id integer, op text, args jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 who record; cfg record; manager boolean; writable boolean;
 room public.eve_study_topics; rid uuid:=(args->>'room')::uuid;
 days int:=(args->>'days')::int; ending timestamptz;
 ref uuid:=(args->>'material')::uuid; parent_id uuid:=(args->>'parent')::uuid;
 fid uuid:=(args->>'file_key')::uuid; bytes bigint; photo bytea; result jsonb;
begin
 if (public.eve_enghub_discussion_channels(device)->'stages' @> jsonb_build_array(level_id)) is not true then
   raise exception 'discussion_unavailable' using errcode='42501';
 end if;
 select * into strict who from public.eve_enghub_discussion_actor(device);
 select * into strict cfg from public.eve_discussion_settings where id=2;
 manager:=coalesce(who.role='admin' and public.enghub_admin_write(),false);
 writable:=cfg.mode='active' and not exists(select from public.eve_discussion_mutes where scope=2 and actor=who.actor and until_at>now());
 if days is not null and days not between 1 and 365 then raise exception 'invalid_duration'; end if;
 ending:=now()+make_interval(days=>days);
 if op='list' then
   select coalesce(jsonb_agg(to_jsonb(t)||jsonb_build_object('archived',coalesce(t.expires<=now(),false),
    'total',(select count(*) from public.eve_topic_messages where topic=t.id)) order by t.created desc),'[]') into result
    from public.eve_study_topics t where stage=level_id;
   return jsonb_build_object('admin',manager,'rooms',result);
 end if;
 if op='create' and manager then
   insert into public.eve_study_topics(stage,subject,title,description,locked,expires)
    select level_id,id,btrim(args->>'title'),coalesce(args->>'description',''),(args->>'locked')::boolean,ending
    from public.eve_subjects where id=(args->>'subject')::uuid and stage=level_id returning id into strict rid;
   return to_jsonb(rid);
 end if;
 select * into strict room from public.eve_study_topics where id=rid and stage=level_id for share;
 if op='download' then
   return (select to_jsonb(file_key) from public.eve_topic_messages where topic=rid and id=(args->>'id')::uuid);
 end if;
 if op='file_check' then
   if not writable or room.locked or room.expires<=now() or cfg.attachment_kb=0 then raise exception 'discussion_unavailable'; end if;
   if (select coalesce(sum((metadata->>'size')::bigint),0) from storage.objects) + 20971520 > 950000000 then raise exception 'storage_full'; end if;
   return 'true'::jsonb;
 end if;
 if op='read' then
   select coalesce(jsonb_agg(to_jsonb(m) order by m.featured desc,m.created desc),'[]') into result from (
    select id,author,body,kind,created,featured,file_name,file_size,material,parent,picture is not null as image
    from public.eve_topic_messages where topic=rid order by featured desc,created desc limit 51 offset greatest(0,(args->>'offset')::int)
   ) m;
   return jsonb_build_object('admin',manager,'room',to_jsonb(room)||jsonb_build_object('archived',coalesce(room.expires<=now(),false)),
    'posts',result,'kb',cfg.attachment_kb,'write',writable and not room.locked and (room.expires is null or room.expires>now()));
 elsif op='image' then
   return (select to_jsonb(encode(picture,'base64')) from public.eve_topic_messages where topic=rid and id=(args->>'id')::uuid);
 elsif op='post' and writable and not room.locked and (room.expires is null or room.expires>now()) then
   perform pg_advisory_xact_lock(hashtextextended(who.actor::text,12));
   if exists(select from public.eve_topic_messages where actor=who.actor and created>now()-make_interval(secs=>cfg.posting_gap)) then raise exception 'discussion_slow_down'; end if;
   if parent_id is not null and not exists(select from public.eve_topic_messages where topic=rid and id=parent_id) then raise exception 'invalid_reply'; end if;
   if ref is not null and not exists(select from public.eve_materials where id=ref and subject_id=room.subject) then raise exception 'invalid_material'; end if;
   if args->>'image' is not null then
    if length(args->>'image')>4*ceil(cfg.attachment_kb*1024.0/3) then raise exception 'discussion_image_limit'; end if;
    photo:=decode(args->>'image','base64');
    if octet_length(photo)>cfg.attachment_kb*1024 or substring(photo from 1 for 3)<>decode('ffd8ff','hex') then raise exception 'discussion_image_limit'; end if;
   end if;
   if fid is not null then
    if cfg.attachment_kb=0 or coalesce(length(args->>'file_name'),0) not between 1 and 180 then raise exception 'invalid_file'; end if;
    select (metadata->>'size')::bigint into strict bytes from storage.objects
     where bucket_id='topic-files' and name='eve_'||rid::text||'/'||fid::text;
    if bytes is null or bytes not between 1 and 20971520 then raise exception 'invalid_file'; end if;
   end if;
   insert into public.eve_topic_messages(topic,actor,author,kind,body,parent,material,picture,file_key,file_name,file_size)
    values(rid,who.actor,who.name,case when parent_id is null then args->>'kind' else 'reply' end,btrim(args->>'body'),parent_id,ref,photo,fid,case when fid is not null then args->>'file_name' end,bytes);
 elsif manager and op='feature' then
   update public.eve_topic_messages set featured=not featured where topic=rid and id=(args->>'id')::uuid;
 elsif manager and op in ('lock','unlock','archive','reopen') then
   update public.eve_study_topics set locked=case when op='archive' then locked else op='lock' end,
    expires=case when op='archive' then now() when op='reopen' then ending else expires end where id=rid;
 else raise exception 'discussion_unavailable' using errcode='42501';
 end if;
 return 'true'::jsonb;
end $$;
create function public.enghub_copy_course(from_evening boolean, source_id uuid, selected_ids uuid[])
returns jsonb language plpgsql security definer set search_path='' as $$
declare meta jsonb; src record; dest uuid; matches int; copied int; m record; added boolean:=false; skipped int:=0;
begin
 select raw_app_meta_data into strict meta from auth.users where id=auth.uid();
 if not public.enghub_session_allowed() or meta->>'enghub_temporary_password'='true'
  or coalesce(meta->>'enghub_role','') not in ('teacher','chapter_representative','admin') then raise exception 'denied'; end if;
 perform pg_advisory_xact_lock(912014,111);
 if from_evening then
 select * into strict src from public.eve_subjects where id=source_id for share;
 else
 select * into strict src from public.subjects where id=source_id for share;
 end if;
 if meta->>'enghub_role'<>'admin' and meta->>'enghub_stage' is distinct from src.stage::text then raise exception 'denied'; end if;
 copied:=0;
 if from_evening then
 select count(*),(array_agg(id))[1] into matches,dest from public.subjects
 where stage=src.stage and semester=src.semester and
 ((nullif(trim(src.code),'') is not null and lower(trim(code))=lower(trim(src.code))) or trim(name_ar)=trim(src.name_ar));
 if matches>1 or exists(select from public.subjects where id=dest and trim(name_ar)<>trim(src.name_ar)) then raise exception 'course_conflict';end if;
 if dest is null then
 insert into public.subjects(stage,semester,code,name_ar,name_en,color)
 values(src.stage,src.semester,src.code,src.name_ar,src.name_en,src.color) returning id into dest;
 added:=true;
 end if;
 for m in select * from public.eve_materials where subject_id=source_id and (selected_ids is null or id=any(selected_ids))
 and not exists(select from unnest(tags) tag where tag like '__enghub_trash_v1:%') for share loop
 if exists(select from public.materials where subject_id=dest and file_url is not distinct from m.file_url and (coalesce(m.file_url,'')<>'' or title=m.title)) then
 skipped:=skipped+1; continue; end if;
 insert into public.materials(subject_id,category,title,description,file_url,file_type,file_size_kb,tags,ai_summary)
 values(dest,m.category,m.title,m.description,m.file_url,m.file_type,m.file_size_kb,m.tags,m.ai_summary);
 copied:=copied+1;
 end loop;
 else
 select count(*),(array_agg(id))[1] into matches,dest from public.eve_subjects
 where stage=src.stage and semester=src.semester and
 ((nullif(trim(src.code),'') is not null and lower(trim(code))=lower(trim(src.code))) or trim(name_ar)=trim(src.name_ar));
 if matches>1 or exists(select from public.eve_subjects where id=dest and trim(name_ar)<>trim(src.name_ar)) then raise exception 'course_conflict';end if;
 if dest is null then
 insert into public.eve_subjects(stage,semester,code,name_ar,name_en,color)
 values(src.stage,src.semester,src.code,src.name_ar,src.name_en,src.color) returning id into dest;
 added:=true;
 end if;
 for m in select * from public.materials where subject_id=source_id and (selected_ids is null or id=any(selected_ids))
 and not exists(select from unnest(tags) tag where tag like '__enghub_trash_v1:%') for share loop
 if exists(select from public.eve_materials where subject_id=dest and file_url is not distinct from m.file_url and (coalesce(m.file_url,'')<>'' or title=m.title)) then
 skipped:=skipped+1; continue; end if;
 insert into public.eve_materials(subject_id,category,title,description,file_url,file_type,file_size_kb,tags,ai_summary)
 values(dest,m.category,m.title,m.description,m.file_url,m.file_type,m.file_size_kb,m.tags,m.ai_summary);
 copied:=copied+1;
 end loop;
 end if;
 if selected_ids is not null and copied+skipped<>cardinality(selected_ids) then raise exception 'invalid_selection';end if;
 return jsonb_build_object('created',added,'copied',copied,'skipped',skipped);
end $$;
revoke all on function public.enghub_copy_course(boolean,uuid,uuid[]) from public,anon;
grant execute on function public.enghub_copy_course(boolean,uuid,uuid[]) to authenticated;
create function public.enghub_shared_file(item uuid, url text)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.materials where file_url=url and id<>item)
 or exists(select from public.eve_materials where file_url=url);
$$;
revoke all on function public.enghub_shared_file(uuid,text) from public,anon;
grant execute on function public.enghub_shared_file(uuid,text) to authenticated;
create function public.eve_enghub_shared_file(item uuid, url text)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.eve_materials where file_url=url and id<>item)
 or exists(select from public.materials where file_url=url);
$$;
revoke all on function public.eve_enghub_shared_file(uuid,text) from public,anon;
grant execute on function public.eve_enghub_shared_file(uuid,text) to authenticated;
