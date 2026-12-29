begin;
create role anon;
create role authenticated;
create schema auth;
create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.user',true),'')::uuid$$;
create function public.enghub_check_api_session() returns void language plpgsql as $$begin if current_setting('test.staff',true) is distinct from 'yes' then raise insufficient_privilege;end if;end$$;
create table public.enghub_presence(identity text);
create function public.enghub_redeem_invite(text,uuid) returns boolean language plpgsql as $$begin if $1='test' then insert into public.enghub_presence values('browser:'||$2::text);return true;end if;return false;end$$;
create function public.enghub_presence_tick(browser_id uuid) returns jsonb language sql as $$select '{"total":1}'::jsonb$$;
create function public.enghub_discussion_actor(uuid) returns boolean language sql security definer as $$select exists(select 1 from public.enghub_presence where identity = 'browser:' || $1::text)$$;
create function public.eve_enghub_discussion_actor(uuid) returns boolean language sql security definer as $$select exists(select 1 from public.enghub_presence where identity = 'browser:' || $1::text)$$;
do $$
declare t text;p text;
begin
 foreach p in array array['','eve_'] loop
  foreach t in array array['subjects','materials','weekly_classes','announcements','platform_settings','study_guides','room_layouts'] loop
    execute format('create table public.%I(id int)',p||t);
    execute format('insert into public.%I values(1)',p||t);
    execute format('alter table public.%I enable row level security',p||t);
    execute format('create policy original on public.%I for select using (true)',p||t);
    execute format('grant select on public.%I to anon,authenticated',p||t);
  end loop;
 end loop;
end$$;
