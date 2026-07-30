-- 001_schema.sql — tables, enums, indexes.
-- Run order: 001_schema → 002_policies → seed-users.ts → 003_seed.

create type public.project_status as enum (
  'draft', 'submitted', 'in_progress', 'completed', 'cancelled'
);

-- company_id references auth.users(id) directly — a company's projects are those
-- where company_id matches their own user id, so there is no companies table.
create table public.projects (
  id         uuid primary key default gen_random_uuid(),
  company_id uuid not null references auth.users (id) on delete cascade,
  title      text not null check (char_length(btrim(title)) between 1 and 200),
  status     public.project_status not null default 'submitted',
  created_at timestamptz not null default now()
);

create table public.project_assignments (
  id            uuid primary key default gen_random_uuid(),
  project_id    uuid not null references public.projects (id) on delete cascade,
  consultant_id uuid not null references auth.users (id) on delete cascade,
  created_at    timestamptz not null default now(),
  unique (project_id, consultant_id)
);

-- RLS applies policy predicates per row, so indexed columns matter here.
-- project_id needs no index of its own: the unique(project_id, consultant_id)
-- btree already covers it.
create index projects_company_id_idx on public.projects (company_id);

create index project_assignments_consultant_id_idx
  on public.project_assignments (consultant_id);
