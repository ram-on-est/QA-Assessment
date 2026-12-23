-- BugLab QA Bug Testing Platform — Supabase Schema
-- Run this script in your Supabase project's SQL Editor.

create extension if not exists "pgcrypto";

create table if not exists public.qa_admins (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  created_at timestamptz not null default now()
);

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
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (session_id, id)
);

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

alter table public.qa_admins enable row level security;
alter table public.qa_sessions enable row level security;
alter table public.qa_bugs enable row level security;
alter table public.qa_submissions enable row level security;
alter table public.qa_activity_logs enable row level security;

create policy "admins_read_allowlist" on public.qa_admins for select using (public.is_qa_admin());
create policy "sessions_insert_public" on public.qa_sessions for insert with check (batch_code = 'QA');
create policy "sessions_admin_read" on public.qa_sessions for select using (public.is_qa_admin());
create policy "sessions_admin_update" on public.qa_sessions for update using (public.is_qa_admin());
create policy "sessions_admin_delete" on public.qa_sessions for delete using (public.is_qa_admin());
drop policy if exists "bugs_insert_public" on public.qa_bugs;
create policy "bugs_insert_public" on public.qa_bugs for insert with check (length(session_id) > 0);
create policy "bugs_admin_read" on public.qa_bugs for select using (public.is_qa_admin());
create policy "bugs_admin_update" on public.qa_bugs for update using (public.is_qa_admin());
create policy "bugs_admin_delete" on public.qa_bugs for delete using (public.is_qa_admin());
drop policy if exists "submissions_insert_public" on public.qa_submissions;
create policy "submissions_insert_public" on public.qa_submissions for insert with check (length(session_id) > 0);
create policy "submissions_admin_read" on public.qa_submissions for select using (public.is_qa_admin());
create policy "logs_insert_public" on public.qa_activity_logs for insert with check (true);
create policy "logs_admin_read" on public.qa_activity_logs for select using (public.is_qa_admin());

-- Enable Realtime WebSocket broadcasts for the Admin Dashboard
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
