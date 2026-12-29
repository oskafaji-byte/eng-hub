create role service_role;
create schema cron;
create table cron.job(jobname text,schedule text,command text,active boolean default true);
create function cron.schedule(text,text,text) returns int language sql as $$insert into cron.job values($1,$2,$3,true);select 1$$;
create function auth.jwt() returns jsonb language sql as $$select '{"app_metadata":{"enghub_role":"teacher"}}'::jsonb$$;
alter table public.enghub_presence add primary key(identity), add column last_seen timestamptz;
create table public.invite_codes(id uuid primary key default gen_random_uuid(),code text default gen_random_uuid()::text,label text,discussion_stage int,is_active boolean default true,uses_count int default 0,max_uses int default 200);
insert into public.invite_codes(code) values('legacy');
create table public.discussion_device_stages(device uuid primary key,stage int);
create table public.discussion_settings(id int,default_stage int);
insert into public.discussion_settings values(1,2);
drop function public.enghub_redeem_invite(text,uuid);

create function public.enghub_can_manage_planning() returns boolean language sql as $$ select coalesce(current_setting('test.admin',true)='yes',false) $$;
create function public.enghub_session_allowed() returns boolean language sql as $$ select true $$;
