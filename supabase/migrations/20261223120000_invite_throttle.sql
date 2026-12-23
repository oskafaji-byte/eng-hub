-- Only aggregate failures. No submitted codes, raw IPs or browser IDs.
create schema enghub_login;
revoke all on schema enghub_login from public, anon, authenticated;
create table enghub_login.windows (
  fingerprint text primary key,
  device_scope boolean not null,
  expires timestamptz not null,
  failures integer not null default 0,
  blocked integer not null default 0
);
create index on enghub_login.windows(expires);
alter table enghub_login.windows enable row level security;
create table enghub_login.config (salt uuid not null default gen_random_uuid());
insert into enghub_login.config default values;
alter table enghub_login.config enable row level security;
revoke all on all tables in schema enghub_login from public, anon, authenticated;

create or replace function public.enghub_redeem_invite(invite_code text, browser_id uuid)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  assigned_stage integer;
  network text := nullif(current_setting('request.headers', true),'')::jsonb ->> 'cf-connecting-ip';
  pepper text := (select salt::text from enghub_login.config);
  device_key text := encode(sha256(convert_to(pepper || floor(extract(epoch from now())/60)::text || 'device' || browser_id::text,'UTF8')), 'hex');
  net_key text := encode(sha256(convert_to(pepper || floor(extract(epoch from now())/60)::text || 'network' || nullif(network,''),'UTF8')), 'hex');
  key_id text;
  n integer;
begin
  if browser_id is null then return false; end if;
  delete from enghub_login.windows where fingerprint in (
    select fingerprint from enghub_login.windows where expires < now() - interval '1 day'
    order by expires, fingerprint limit 100 for update skip locked
  );
  -- Lock shared network first. A network quota is supplemental when the gateway supplies it.
  foreach key_id in array array[net_key, device_key] loop
    continue when key_id is null;
    insert into enghub_login.windows as w (fingerprint,device_scope,expires)
      values (key_id,key_id=device_key,date_trunc('minute',now())+interval '1 minute')
      on conflict (fingerprint) do update set failures=w.failures
      returning failures into n;
    if n >= (case when key_id=device_key then 5 else 60 end) then
      update enghub_login.windows set blocked=blocked+1 where fingerprint=key_id;
      return false;
    end if;
  end loop;

  if length(invite_code) between 1 and 64 then
    update public.invite_codes set uses_count=uses_count+1
      where id=(select id from public.invite_codes where upper(code)=upper(btrim(invite_code)) order by id limit 1)
        and is_active and uses_count < coalesce(max_uses,100)
      returning discussion_stage into assigned_stage;
    if found then
      insert into public.enghub_presence (identity,last_seen)
        values ('browser:' || browser_id::text,now())
        on conflict (identity) do update set last_seen=greatest(public.enghub_presence.last_seen,excluded.last_seen);
      insert into public.discussion_device_stages (device,stage)
        select browser_id,coalesce(assigned_stage,default_stage) from public.discussion_settings where id=1
        on conflict (device) do update set stage=excluded.stage;
      return true;
    end if;
  end if;
  update enghub_login.windows set failures=failures+1 where fingerprint in (device_key,net_key);
  return false;
end $$;
revoke execute on function public.enghub_redeem_invite(text,uuid) from public;
grant execute on function public.enghub_redeem_invite(text,uuid) to anon,authenticated;
