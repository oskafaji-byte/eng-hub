-- Explicit pairs. No visibility of the other catalog's rows through the client.
create schema enghub_pairs;
revoke all on schema enghub_pairs from public, anon, authenticated;
create table enghub_pairs.links (
 day_id uuid primary key references public.materials(id) on delete cascade,
 eve_id uuid unique not null references public.eve_materials(id) on delete cascade
);
alter table enghub_pairs.links enable row level security;
revoke all on enghub_pairs.links from public,anon,authenticated;

-- Only unambiguous matching lectures. Never infer a link again after detachment.
insert into enghub_pairs.links
select d.id,e.id from public.materials d join public.eve_materials e using(file_url)
join public.subjects s on s.id=d.subject_id join public.eve_subjects t on t.id=e.subject_id
where d.file_url like 'https://%'
and (s.stage,s.semester,s.name_ar,d.title,d.description,d.category,d.file_type,d.file_size_kb,d.tags,d.ai_summary)
 is not distinct from (t.stage,t.semester,t.name_ar,e.title,e.description,e.category,e.file_type,e.file_size_kb,e.tags,e.ai_summary)
and not exists(select from unnest(d.tags) tag where tag like '__enghub_trash_v1:%')
and not exists(select from public.materials other where other.file_url=d.file_url and other.id<>d.id)
and not exists(select from public.eve_materials other where other.file_url=e.file_url and other.id<>e.id);

create or replace function public.enghub_copy_course(from_evening boolean, source_id uuid, selected_ids uuid[])
returns jsonb language plpgsql security definer set search_path='' as $$
declare target_id uuid; meta jsonb; src record; dest uuid; matches int; copied int; m record; added boolean:=false; skipped int:=0;
begin
 select raw_app_meta_data into strict meta from auth.users where id=auth.uid();
 if public.enghub_session_allowed() is not true or meta->>'enghub_temporary_password'='true'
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
 if exists(select from enghub_pairs.links where eve_id=m.id) or exists(select from public.materials where subject_id=dest and file_url is not distinct from m.file_url and (coalesce(m.file_url,'')<>'' or title=m.title)) then
 skipped:=skipped+1; continue; end if;
 insert into public.materials(subject_id,category,title,description,file_url,file_type,file_size_kb,tags,ai_summary)
 values(dest,m.category,m.title,m.description,m.file_url,m.file_type,m.file_size_kb,m.tags,m.ai_summary) returning id into target_id;
 insert into enghub_pairs.links values(case when from_evening then target_id else m.id end,case when from_evening then m.id else target_id end);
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
 if exists(select from enghub_pairs.links where day_id=m.id) or exists(select from public.eve_materials where subject_id=dest and file_url is not distinct from m.file_url and (coalesce(m.file_url,'')<>'' or title=m.title)) then
 skipped:=skipped+1; continue; end if;
 insert into public.eve_materials(subject_id,category,title,description,file_url,file_type,file_size_kb,tags,ai_summary)
 values(dest,m.category,m.title,m.description,m.file_url,m.file_type,m.file_size_kb,m.tags,m.ai_summary) returning id into target_id;
 insert into enghub_pairs.links values(case when from_evening then target_id else m.id end,case when from_evening then m.id else target_id end);
 copied:=copied+1;
 end loop;
 end if;
 if selected_ids is not null and copied+skipped<>cardinality(selected_ids) then raise exception 'invalid_selection';end if;
 return jsonb_build_object('created',added,'copied',copied,'skipped',skipped);
end $$;
revoke all on function public.enghub_copy_course(boolean,uuid,uuid[]) from public,anon;
grant execute on function public.enghub_copy_course(boolean,uuid,uuid[]) to authenticated;

create function public.enghub_link_stats(evening boolean)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if public.enghub_admin_write() is not true or not exists(select from auth.users where id=auth.uid() and raw_app_meta_data->>'enghub_role'='admin') then raise exception 'denied'; end if;
 return (
 with files as (
   select file_url,file_size_kb from public.materials
   union all select file_url,file_size_kb from public.eve_materials
 ), sizes as (
   select file_url,max(file_size_kb) kb from files where file_url<>'' and file_size_kb>0 group by file_url
 )
 select jsonb_build_object('kb',coalesce(sum(kb),0),'files',count(*),
   'linked',coalesce((select jsonb_agg(case when evening then eve_id else day_id end) from enghub_pairs.links),'[]'::jsonb)) from sizes);
end $$;

-- Locks serialize edits with course copies. Save and optional detach are one transaction.
create function public.enghub_save_lecture(evening boolean, item uuid, expected_url text, linked boolean, detach boolean, patch jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare
 d uuid; e uuid; current_row record; dest uuid; new_tags text[]; replacement boolean; shared boolean;
begin
 if public.enghub_admin_write() is not true or not exists(select from auth.users where id=auth.uid() and raw_app_meta_data->>'enghub_role'='admin') then raise exception 'denied'; end if;
 perform pg_advisory_xact_lock(912014,111);
 select day_id,eve_id into d,e from enghub_pairs.links
   where case when evening then eve_id else day_id end=item for update;
 shared:=found;
 if shared is distinct from linked or evening is null or detach is null then raise exception 'refresh'; end if;
 if evening then
   select * into strict current_row from public.eve_materials where id=item for update;
   e:=item;
 else
   select * into strict current_row from public.materials where id=item for update;
   d:=item;
 end if;
 if coalesce(current_row.file_url,'') is distinct from expected_url or exists(select from unnest(current_row.tags) tag where tag like '__enghub_trash_v1:%') then raise exception 'refresh'; end if;
 if detach then
   delete from enghub_pairs.links where day_id=d and eve_id=e;
   if evening then d:=null; else e:=null; end if;
 end if;
 dest:=(patch->>'subjectId')::uuid;
 if dest is null or (shared and not detach and dest<>current_row.subject_id) then raise exception 'detach_first'; end if;
 new_tags:=array(select jsonb_array_elements_text(patch->'tags'));
 replacement:=patch ? 'fileUrl';
 if nullif(trim(patch->>'title'),'') is null or exists(select from unnest(new_tags) tag where tag like '__enghub_trash_v1:%')
 or (replacement and (coalesce(patch->>'fileUrl','') not like 'https://%' or coalesce(patch->>'fileType','') not in ('image','pdf','doc') or coalesce((patch->>'fileSizeKb')::integer,0)<1)) then raise exception 'invalid'; end if;
 if d is not null then
   update public.materials m set
     subject_id=case when not evening then dest else m.subject_id end,
     title=patch->>'title', description=patch->>'description', category=patch->>'category',
     tags=new_tags || array(select tag from unnest(m.tags) tag where tag like '__enghub_trash_v1:%'),
     file_url=case when replacement then patch->>'fileUrl' else m.file_url end,
     file_type=case when replacement then patch->>'fileType' else m.file_type end,
     file_size_kb=case when replacement then (patch->>'fileSizeKb')::integer else m.file_size_kb end,
     ai_summary=case when replacement then null else m.ai_summary end
   where id=d and coalesce(m.file_url,'')=expected_url;
   if not found then raise exception 'refresh'; end if;
 end if;
 if e is not null then
   update public.eve_materials m set
     subject_id=case when evening then dest else m.subject_id end,
     title=patch->>'title', description=patch->>'description', category=patch->>'category',
     tags=new_tags || array(select tag from unnest(m.tags) tag where tag like '__enghub_trash_v1:%'),
     file_url=case when replacement then patch->>'fileUrl' else m.file_url end,
     file_type=case when replacement then patch->>'fileType' else m.file_type end,
     file_size_kb=case when replacement then (patch->>'fileSizeKb')::integer else m.file_size_kb end,
     ai_summary=case when replacement then null else m.ai_summary end
   where id=e and coalesce(m.file_url,'')=expected_url;
   if not found then raise exception 'refresh'; end if;
 end if;
end $$;
revoke all on function public.enghub_link_stats(boolean),public.enghub_save_lecture(boolean,uuid,text,boolean,boolean,jsonb) from public,anon;
grant execute on function public.enghub_link_stats(boolean),public.enghub_save_lecture(boolean,uuid,text,boolean,boolean,jsonb) to authenticated;
