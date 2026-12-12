-- ============================================================================
-- EngHub Database Schema (Supabase / PostgreSQL)
-- يدعم: 6 مراحل، إدارة القسم، رموز الدعوة، المواد، المحاضرات، التعليقات، التبليغات
-- ============================================================================

-- 1. جدول إعدادات المنصة (صف واحد يتم تحديثه من المدير)
create table if not exists public.platform_settings (
  id int primary key default 1,
  college_name_ar text not null default 'كلية الهندسة',
  college_name_en text not null default 'College of Engineering',
  department_name_ar text not null default 'قسم الهندسة (قابل للتعديل)',
  department_name_en text not null default 'Engineering Department',
  active_stages int[] not null default '{1,2,3,4,5,6}',
  active_categories text[] not null default '{lecture,lab,summary,assignment,exam,link,preparation}',
  default_stage int not null default 2 check (default_stage between 1 and 6),
  registration_mode text not null default 'invite' check (registration_mode in ('invite', 'open')),
  updated_at timestamptz not null default now()
);

insert into public.platform_settings (id) values (1) on conflict (id) do nothing;

-- 2. جدول رموز الدعوة
create table if not exists public.invite_codes (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  label text,
  max_uses int default 100,
  uses_count int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 3. جدول المستخدمين والصلاحيات
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  role text not null default 'student' check (role in ('admin', 'contributor', 'student')),
  stage int not null default 2 check (stage between 1 and 6),
  created_at timestamptz not null default now()
);

-- 4. جدول المواد الدراسية
create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  stage int not null check (stage between 1 and 6),
  semester int not null default 1 check (semester in (1, 2)),
  code text not null,
  name_ar text not null,
  name_en text not null,
  color text not null default '#2563eb',
  created_at timestamptz not null default now()
);

-- 5. جدول المحاضرات والملفات
create table if not exists public.materials (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  category text not null check (category in ('lecture', 'lab', 'summary', 'assignment', 'exam', 'link', 'preparation')),
  title text not null,
  description text,
  file_url text not null,
  file_type text not null check (file_type in ('pdf', 'image', 'link', 'doc')),
  file_size_kb int default 0,
  tags text[] default '{}',
  ai_summary text,
  uploaded_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

-- 6. جدول النقاشات والأسئلة المرتبطة بكل محاضرة
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  material_id uuid not null references public.materials(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  author_name text not null,
  author_role text not null default 'student',
  body text not null,
  is_pinned_answer boolean not null default false,
  created_at timestamptz not null default now()
);

-- 7. جدول التبليغات الرسمية (بديل قناة التليكرام)
create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  priority text not null default 'general' check (priority in ('general', 'urgent', 'exam', 'schedule', 'rooms', 'preparation')),
  stage int check (stage between 1 and 6), -- NULL يعني لكل المراحل
  is_pinned boolean not null default false,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

-- ============================================================================
-- تفعيل حماية الصفوف (Row Level Security)
-- ============================================================================
alter table public.platform_settings enable row level security;
alter table public.invite_codes enable row level security;
alter table public.profiles enable row level security;
alter table public.subjects enable row level security;
alter table public.materials enable row level security;
alter table public.comments enable row level security;
alter table public.announcements enable row level security;

-- القراءة والكتابة عبر بوابة رمز الدعوة (بدون تسجيل دخول Supabase Auth)
create policy "Public read settings" on public.platform_settings for select using (true);
create policy "Public write settings" on public.platform_settings for all using (true) with check (true);

create policy "Public read invite_codes" on public.invite_codes for select using (true);
create policy "Public write invite_codes" on public.invite_codes for all using (true) with check (true);

create policy "Public read subjects" on public.subjects for select using (true);

create policy "Public read materials" on public.materials for select using (true);
create policy "Public write materials" on public.materials for all using (true) with check (true);

create policy "Public read comments" on public.comments for select using (true);
create policy "Public write comments" on public.comments for all using (true) with check (true);

create policy "Public read announcements" on public.announcements for select using (true);
create policy "Public write announcements" on public.announcements for all using (true) with check (true);

-- تفعيل البث اللحظي لجميع الجداول (Realtime)
do $$
declare
  tbl text;
begin
  foreach tbl in array array['announcements', 'subjects', 'materials', 'comments', 'platform_settings'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = tbl
    ) then
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    end if;
  end loop;
end $$;

-- ============================================================================
-- تخزين الملفات والمحاضرات (Supabase Storage - Bucket: materials)
-- ============================================================================
insert into storage.buckets (id, name, public)
values ('materials', 'materials', true)
on conflict (id) do nothing;

do $$
begin
  if not exists (
    select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'Public read materials bucket'
  ) then
    create policy "Public read materials bucket"
      on storage.objects for select
      using (bucket_id = 'materials');
  end if;

  if not exists (
    select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'Public upload materials bucket'
  ) then
    create policy "Public upload materials bucket"
      on storage.objects for insert
      with check (bucket_id = 'materials');
  end if;

  if not exists (
    select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'Public delete materials bucket'
  ) then
    create policy "Public delete materials bucket"
      on storage.objects for delete
      using (bucket_id = 'materials');
  end if;
end $$;
create or replace function public.delete_empty_subject(target_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  -- Block concurrent foreign-key references until the transaction ends.
  perform 1 from public.subjects where id = target_id for update;
  if not found then
    return;
  end if;

  if exists (select 1 from public.materials where subject_id = target_id) then
    raise exception 'Subject contains lectures' using errcode = '23503';
  end if;

  delete from public.subjects where id = target_id;
end;
$$;

begin;

drop policy if exists "Public write subjects" on public.subjects;
revoke insert, update, delete, truncate on table public.subjects from public, anon, authenticated;
revoke execute on function public.delete_empty_subject(uuid) from public, anon, authenticated;
grant execute on function public.delete_empty_subject(uuid) to service_role;
grant select, insert, update, delete on table public.subjects to service_role;

commit;
