create or replace function public.enghub_pulse_add(batch jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare
 stamp timestamp := now() at time zone 'Asia/Baghdad';
begin
 if pg_column_size(batch)>16384 or jsonb_array_length(batch->'items')>48 or
 batch->>'period' not in ('morning','evening') or batch->>'device' not in ('iOS','Android','Windows','Other')
 or batch->>'stage' !~ '^[1-6]$' or batch->>'build' !~ '^[a-zA-Z0-9_-]{1,32}$' then raise exception 'invalid'; end if;
 insert into public.enghub_pulse as target
 select stamp::date,extract(hour from stamp)::smallint,batch->>'period',(batch->>'stage')::smallint,
 batch->>'device',batch->>'build',k,coalesce(id,'00000000-0000-0000-0000-000000000000'::uuid),sum(v)
 from jsonb_to_recordset(batch->'items') as a(k text,id uuid,v integer)
 where k ~ '^((up_|down_|quick_|reach_|simplify_|speed_|explain_)?(courses|announcements|planning|rooms|chat|offline|study|day|library|review|tools|sanad|lecture|summary|quiz|discussion)|done|hit|miss|failed|download|saved|saveFail|loadFail|broken|slow|sync|ms|page|pageMs|win|retry|recovered|repeated|helpful|joined|voted|summaryCopy|downloadFail|offlineFail|missingFile|quotaFail|finishedQuiz|expiredQuiz|summaryYes|summaryNo|aiRequest|aiReject|aiLimit|tokenUnits|browserDay|sessionStart|activeSec|op(Load|Sync|File|Notice|Settings)(Count|Ms|Slow|Fail))$'
 and v between 1 and (case when (k in ('ms','pageMs','activeSec') or k like 'op%Ms') then 600000 else 100 end)
 and ((k='lecture' and case when batch->>'period'='morning' then exists(select 1 from public.materials m where m.id=a.id)
 else exists(select 1 from public.eve_materials m where m.id=a.id) end) or (k<>'lecture' and id is null))
 group by k,id order by k,id
 on conflict (d,h,shift,stage,device,build,metric,material) do update set n=target.n+excluded.n;
 delete from public.enghub_pulse where d < stamp::date-89;
end $$;
revoke all on function public.enghub_pulse_add(jsonb) from public, anon, authenticated;
grant execute on function public.enghub_pulse_add(jsonb) to service_role;

create or replace function public.enghub_pulse_report(days integer,scope text,grade integer,platform text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare today date := (now() at time zone 'Asia/Baghdad')::date;
begin
 if (public.enghub_can_manage_planning() and public.enghub_session_allowed()) is not true or days is null or days not in (1,7,30) then raise exception 'denied'; end if;
 return (with base as (
 select * from public.enghub_pulse where d>today-2*days and (scope='all' or shift=scope)
 and (platform not like 'recent:%' or build like 'v2-%')
 and (grade=0 or stage=grade) and (regexp_replace(platform,'^recent:','')='all' or device=regexp_replace(platform,'^recent:',''))
 ), opens as (select * from base where d>today-days and metric in ('courses','announcements','planning','rooms','chat','offline','study','day','library','review','tools','sanad','lecture','summary','quiz','discussion')),
 ranks as (
 select shift,material,sum(n) n from opens where metric='lecture' group by shift,material
 ), titles as (
 select r.*,m.title,s.name_ar,s.name_en,s.id subject,s.stage subject_stage from ranks r join public.materials m on r.shift='morning' and m.id=r.material join public.subjects s on s.id=m.subject_id
 union all select r.*,m.title,s.name_ar,s.name_en,s.id,s.stage from ranks r join public.eve_materials m on r.shift='evening' and m.id=r.material join public.eve_subjects s on s.id=m.subject_id
 ), totals as (
 select 'capacity' g,'database' k,pg_database_size(current_database()) v
 union all select 'capacity','storage',coalesce(sum((metadata->>'size')::bigint),0) from storage.objects
 union all select 'metric',metric,sum(n) from base where d>today-days group by metric
 union all select 'previous',metric,sum(n) from base where d<=today-days group by metric
 union all select 'hour',h::text,sum(n) from opens group by h
 union all select 'device',device,sum(n) from opens group by device
 union all select 'period',shift,sum(n) from opens group by shift
 union all select 'stage',stage::text,sum(n) from opens group by stage
 union all select 'date',d::text,sum(n) from opens group by d
 union all select 'release',build,sum(n) from opens group by build
 union all select 'errors',device,sum(n) from base where d>today-days and metric in ('failed','saveFail','loadFail','broken','downloadFail','missingFile','quotaFail','offlineFail','aiReject') group by device
 union all select 'lecture',title||' · '||name_ar||' · '||shift,n from titles
 union all select 'subject',name_ar||' · '||shift||' · '||subject_stage,sum(n) from titles group by subject,name_ar,shift,subject_stage
 )
 select coalesce(jsonb_agg(jsonb_build_array(g,k,v) order by v desc),'[]') from
 (select *,row_number() over(partition by g order by v desc) pos from totals) ranked
 where g not in ('subject','lecture') or pos<=10);
end $$;
revoke all on function public.enghub_pulse_report(integer,text,integer,text) from public,anon;
grant execute on function public.enghub_pulse_report(integer,text,integer,text) to authenticated;
