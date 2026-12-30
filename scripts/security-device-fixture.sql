savepoint security_fixture;
create table auth.users(id uuid primary key, banned_until timestamptz, raw_app_meta_data jsonb);
create table auth.sessions(id uuid primary key, user_id uuid, not_after timestamptz);
create or replace function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('session_id',current_setting('test.sid'))$$;
