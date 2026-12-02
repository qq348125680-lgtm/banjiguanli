-- V7 RC disposable LOCAL Supabase baseline for genuine Auth/PostgREST tests.
-- Never install in a school cloud project or copy this file into production migrations.
-- Unlike tests/postgres/bootstrap.sql, this file DOES NOT replace auth.uid()
-- or invent the authenticated/anon roles; the real local Supabase stack owns them.
create extension if not exists pgcrypto;
create table public.classes(
  id uuid primary key,
  owner_id uuid not null references auth.users(id),
  name text not null
);
create table public.students(
  id uuid primary key,
  class_id uuid not null references public.classes(id),
  student_no text not null,
  name text not null,
  archived_at timestamptz
);
create table public.class_delegates(
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id),
  user_id uuid not null references auth.users(id),
  student_id uuid references public.students(id),
  duty text not null default '班干部',
  enabled boolean not null default true
);
create table public.cadre_submissions(
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id),
  student_id uuid not null references public.students(id),
  submitted_by uuid not null references auth.users(id),
  entry_type text not null check(entry_type in ('考勤','请假','违纪')),
  occurred_on date not null,
  details jsonb not null default '{}'::jsonb,
  status text not null default '待审核' check(status in('待审核','已通过','已驳回')),
  review_note text not null default '',
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create table public.attendance(
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id),
  on_date date not null,
  status text not null check(status in('出勤','迟到','缺勤','事假','病假')),
  note text default '',
  created_at timestamptz not null default now(),
  unique(student_id,on_date)
);
alter table public.classes enable row level security;
alter table public.students enable row level security;
alter table public.class_delegates enable row level security;
alter table public.cadre_submissions enable row level security;
alter table public.attendance enable row level security;
grant usage on schema public to authenticated, anon;
grant select on public.classes, public.students, public.class_delegates,
  public.cadre_submissions, public.attendance to authenticated;
grant insert on public.cadre_submissions to authenticated;
-- RLS is SERVER-side and applies to real Auth JWTs, not synthetic request.jwt.claim.sub.
create policy v7_local_classes_owner on public.classes for select to authenticated
  using(owner_id=(select auth.uid()));
create policy v7_local_students_owner on public.students for select to authenticated
  using(exists(select 1 from public.classes c where c.id=class_id
    and c.owner_id=(select auth.uid())));
create policy delegates_self_read on public.class_delegates for select to authenticated
  using(user_id=(select auth.uid()));
create policy submissions_cadre_insert on public.cadre_submissions for insert to authenticated
  with check(status='待审核' and submitted_by=(select auth.uid())
    and reviewed_by is null and reviewed_at is null
    and exists(select 1 from public.class_delegates d where
      d.class_id=cadre_submissions.class_id and d.user_id=(select auth.uid())
      and d.enabled is true));
create policy submissions_cadre_read on public.cadre_submissions for select to authenticated
  using(submitted_by=(select auth.uid()) and
    exists(select 1 from public.class_delegates d where d.class_id=cadre_submissions.class_id
      and d.user_id=(select auth.uid()) and d.enabled is true));
create policy submissions_teacher on public.cadre_submissions for all to authenticated
  using(exists(select 1 from public.classes c where c.id=class_id
      and c.owner_id=(select auth.uid())))
  with check(exists(select 1 from public.classes c where c.id=class_id
      and c.owner_id=(select auth.uid())));
create policy v7_local_attendance_owner on public.attendance for select to authenticated
  using(exists(select 1 from public.students s
    join public.classes c on c.id=s.class_id
    where s.id=student_id and c.owner_id=(select auth.uid())));
-- Least-privilege fixture only; privileged Alpha45 RPCs are installed
-- as a separate migration and scoped by their own auth.uid() checks.
