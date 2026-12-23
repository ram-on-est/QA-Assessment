export const SUPABASE_SCHEMA_SQL = `-- BugLab QA Bug Testing Platform — Supabase Schema
-- Run this script in your Supabase project's SQL Editor.

create extension if not exists "pgcrypto";

-- 1. Admin allow-list (add your admin user UID or email after creating an Auth user)
create table if not exists public.qa_admins (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  created_at timestamptz not null default now()
);

-- Helper function to check whether the signed-in user is an admin
create or replace function public.is_qa_admin()
returns boolean
language sql
stable
security definer
as $$
  select exists (
    select 1
    from public.qa_admins
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

-- 2. Candidate assessment sessions
create table if not exists public.qa_sessions (
  id text primary key,
  full_name text not null,
  email text not null,
  track text not null default 'QA Testing & Automation',
  batch_code text not null default 'QA',
  role text not null default 'candidate' check (role in ('candidate', 'assessor', 'admin')),
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  status text not null default 'in_progress' check (status in ('in_progress', 'submitted', 'auto_submitted')),
  created_at timestamptz not null default now()
);

create index if not exists idx_qa_sessions_email on public.qa_sessions (lower(email));
create index if not exists idx_qa_sessions_started_at on public.qa_sessions (started_at desc);
create index if not exists idx_qa_sessions_status on public.qa_sessions (status);

-- 3. Individual bugs logged by testers
create table if not exists public.qa_bugs (
  id text not null,
  session_id text not null references public.qa_sessions(id) on delete cascade,
  rule_id text,
  difficulty text check (difficulty in ('Easy', 'Medium', 'Hard', 'Super Hard')),
  title text not null,
  severity text not null check (severity in ('Critical', 'High', 'Medium', 'Low')),
  status text not null default 'Open' check (status in ('Open', 'Confirmed', 'In Progress', 'Resolved')),
  category text not null,
  route text not null,
  selector text not null default '',
  source text not null default 'Manual' check (source in ('Manual', 'Automated Scan')),
  expected text not null default '',
  actual text not null default '',
  steps_to_reproduce jsonb not null default '[]'::jsonb,
  evidence text not null default '',
  notes text not null default '',
  attachments jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (session_id, id)
);

-- Safe migration if qa_bugs already existed before attachments support
alter table public.qa_bugs
  add column if not exists attachments jsonb not null default '[]'::jsonb;

create index if not exists idx_qa_bugs_session_id on public.qa_bugs (session_id);
create index if not exists idx_qa_bugs_severity on public.qa_bugs (severity);

-- 4. Graded assessment submissions
create table if not exists public.qa_submissions (
  id text primary key,
  session_id text not null references public.qa_sessions(id) on delete cascade,
  candidate_name text not null,
  candidate_email text not null,
  total_points numeric(4,1) not null default 0,
  max_points numeric(4,1) not null default 20,
  percentage numeric(5,2) not null default 0,
  exact_count integer not null default 0,
  partial_count integer not null default 0,
  unmatched_count integer not null default 0,
  missed_count integer not null default 20,
  easy_points numeric(3,1) not null default 0,
  medium_points numeric(3,1) not null default 0,
  hard_points numeric(3,1) not null default 0,
  super_hard_points numeric(3,1) not null default 0,
  auto_submitted boolean not null default false,
  note text not null default '',
  items jsonb not null default '[]'::jsonb,
  submitted_at timestamptz not null default now()
);

create index if not exists idx_qa_submissions_submitted_at on public.qa_submissions (submitted_at desc);
create index if not exists idx_qa_submissions_session_id on public.qa_submissions (session_id);
create index if not exists idx_qa_submissions_retention on public.qa_submissions (session_id, submitted_at desc, total_points);

-- 5. Full tester activity logs (visible only to admins)
create table if not exists public.qa_activity_logs (
  id text primary key,
  session_id text references public.qa_sessions(id) on delete set null,
  actor_name text not null,
  actor_email text not null,
  action text not null,
  route text not null default 'sandbox',
  details text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_qa_activity_logs_created_at on public.qa_activity_logs (created_at desc);
create index if not exists idx_qa_activity_logs_session_id on public.qa_activity_logs (session_id);

-- Updated-at trigger for qa_bugs
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_qa_bugs_updated_at on public.qa_bugs;
create trigger trg_qa_bugs_updated_at
  before update on public.qa_bugs
  for each row execute function public.set_updated_at();

-- Enable Row Level Security (RLS)
alter table public.qa_admins enable row level security;
alter table public.qa_sessions enable row level security;
alter table public.qa_bugs enable row level security;
alter table public.qa_submissions enable row level security;
alter table public.qa_activity_logs enable row level security;

-- Admin allow-list: only admins can read
drop policy if exists "admins_read_allowlist" on public.qa_admins;
create policy "admins_read_allowlist"
  on public.qa_admins for select
  using (public.is_qa_admin());

-- Sessions: candidates may create/update their own session; admins read all
drop policy if exists "sessions_insert_public" on public.qa_sessions;
create policy "sessions_insert_public"
  on public.qa_sessions for insert
  with check (batch_code = 'QA');

drop policy if exists "sessions_admin_read" on public.qa_sessions;
create policy "sessions_admin_read"
  on public.qa_sessions for select
  using (public.is_qa_admin());

drop policy if exists "sessions_admin_update" on public.qa_sessions;
create policy "sessions_admin_update"
  on public.qa_sessions for update
  using (public.is_qa_admin());

drop policy if exists "sessions_admin_delete" on public.qa_sessions;
create policy "sessions_admin_delete"
  on public.qa_sessions for delete
  using (public.is_qa_admin());

-- Bugs: candidates may log bugs into a valid session (FK enforces existence); admins read/manage all
drop policy if exists "bugs_insert_public" on public.qa_bugs;
create policy "bugs_insert_public"
  on public.qa_bugs for insert
  with check (length(session_id) > 0);

drop policy if exists "bugs_admin_read" on public.qa_bugs;
create policy "bugs_admin_read"
  on public.qa_bugs for select
  using (public.is_qa_admin());

drop policy if exists "bugs_admin_update" on public.qa_bugs;
create policy "bugs_admin_update"
  on public.qa_bugs for update
  using (public.is_qa_admin());

drop policy if exists "bugs_admin_delete" on public.qa_bugs;
create policy "bugs_admin_delete"
  on public.qa_bugs for delete
  using (public.is_qa_admin());

-- Submissions: candidates may submit their assessment (FK enforces existence); admins read all
drop policy if exists "submissions_insert_public" on public.qa_submissions;
create policy "submissions_insert_public"
  on public.qa_submissions for insert
  with check (length(session_id) > 0);

drop policy if exists "submissions_admin_read" on public.qa_submissions;
create policy "submissions_admin_read"
  on public.qa_submissions for select
  using (public.is_qa_admin());

-- Activity logs: candidates append events; only admins can view logs
drop policy if exists "logs_insert_public" on public.qa_activity_logs;
create policy "logs_insert_public"
  on public.qa_activity_logs for insert
  with check (true);

drop policy if exists "logs_admin_read" on public.qa_activity_logs;
create policy "logs_admin_read"
  on public.qa_activity_logs for select
  using (public.is_qa_admin());

-- Enable Realtime WebSocket broadcasts for live Admin Dashboard updates
do $$
begin
  alter publication supabase_realtime add table public.qa_sessions;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.qa_bugs;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.qa_submissions;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.qa_activity_logs;
exception when duplicate_object then null;
end $$;

-- 3-day data retention for Failed / No Hire submissions (latest score < 10.0 pts)
create or replace function public.purge_expired_no_hire_sessions()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_deleted integer := 0;
begin
  if auth.uid() is not null and not public.is_qa_admin() then
    raise exception 'forbidden: admin access required';
  end if;

  with latest_subs as (
    select distinct on (session_id)
      session_id,
      total_points,
      submitted_at
    from public.qa_submissions
    order by session_id, submitted_at desc
  ),
  expired as (
    select session_id
    from latest_subs
    where total_points < 10
      and submitted_at < now() - interval '3 days'
  ),
  del_logs as (
    delete from public.qa_activity_logs
    where session_id in (select session_id from expired)
  ),
  del_sessions as (
    delete from public.qa_sessions
    where id in (select session_id from expired)
    returning id
  )
  select count(*) into v_deleted from del_sessions;

  return v_deleted;
end;
$$;

revoke all on function public.purge_expired_no_hire_sessions() from public, anon;
grant execute on function public.purge_expired_no_hire_sessions() to authenticated;

-- Image attachments storage bucket (max 5 MB, images only)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'bug-attachments',
  'bug-attachments',
  true,
  5242880,
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif']
)
on conflict (id) do update set
  public = true,
  file_size_limit = 5242880,
  allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

drop policy if exists "bug_attachments_public_read" on storage.objects;
create policy "bug_attachments_public_read"
  on storage.objects for select
  using (bucket_id = 'bug-attachments');

drop policy if exists "bug_attachments_public_upload" on storage.objects;
create policy "bug_attachments_public_upload"
  on storage.objects for insert
  with check (bucket_id = 'bug-attachments');

drop policy if exists "bug_attachments_admin_delete" on storage.objects;
create policy "bug_attachments_admin_delete"
  on storage.objects for delete
  using (bucket_id = 'bug-attachments' and public.is_qa_admin());

-- 1-day data retention for uploaded bug screenshot attachments
create or replace function public.purge_expired_bug_attachments()
returns integer
language plpgsql
security definer
set search_path = public, storage
as $$
declare
  v_deleted integer := 0;
begin
  if auth.uid() is not null and not public.is_qa_admin() then
    raise exception 'forbidden: admin access required';
  end if;

  update public.qa_bugs b
  set attachments = coalesce((
    select jsonb_agg(att)
    from jsonb_array_elements(b.attachments) as att
    where coalesce((att ->> 'uploadedAt')::timestamptz, b.created_at) >= now() - interval '1 day'
  ), '[]'::jsonb)
  where jsonb_array_length(b.attachments) > 0
    and exists (
      select 1
      from jsonb_array_elements(b.attachments) as att
      where coalesce((att ->> 'uploadedAt')::timestamptz, b.created_at) < now() - interval '1 day'
    );

  with removed as (
    delete from storage.objects
    where bucket_id = 'bug-attachments'
      and created_at < now() - interval '1 day'
    returning id
  )
  select count(*) into v_deleted from removed;

  return v_deleted;
end;
$$;

revoke all on function public.purge_expired_bug_attachments() from public, anon;
grant execute on function public.purge_expired_bug_attachments() to authenticated;

-- Optional: schedule automatic cleanup via pg_cron (enable pg_cron in Database -> Extensions)
do $$
begin
  perform cron.schedule(
    'buglab-purge-no-hire-3d',
    '0 3 * * *',
    $job$select public.purge_expired_no_hire_sessions();$job$
  );
  perform cron.schedule(
    'buglab-purge-attachments-1d',
    '0 */6 * * *',
    $job$select public.purge_expired_bug_attachments();$job$
  );
exception when others then
  null;
end $$;

-- Seed your admin email (replace with your Supabase Auth email):
-- insert into public.qa_admins (email) values ('admin@yourcompany.com') on conflict do nothing;
`;

export const SUPABASE_ENV_SNIPPET = `VITE_SUPABASE_URL="https://YOUR_PROJECT_REF.supabase.co"
VITE_SUPABASE_ANON_KEY="YOUR_SUPABASE_ANON_PUBLIC_KEY"`;
