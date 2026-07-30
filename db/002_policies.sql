-- 002_policies.sql — helper functions, grants, and RLS policies.
--
-- Role source: raw_app_metadata.role on auth.users, surfacing in the JWT as
-- auth.jwt() -> 'app_metadata' ->> 'role'. Writable only with the secret key.
-- user_metadata is NOT used: it is user-editable, so a consultant could
-- self-promote to admin.

-- ---------------------------------------------------------------------------
-- Helper functions
-- ---------------------------------------------------------------------------

create or replace function public.current_app_role()
returns text
language sql
stable
set search_path = ''
as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '');
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
set search_path = ''
as $$
  select public.current_app_role() = 'admin';
$$;

-- SECURITY DEFINER on purpose: the consultant SELECT policy on projects reads
-- project_assignments, whose own policy reads back from projects. Running this as
-- the owner bypasses RLS on the inner read and breaks that recursion.
create or replace function public.is_assigned_consultant(p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.project_assignments pa
    where pa.project_id = p_project_id
      and pa.consultant_id = (select auth.uid())
  );
$$;

-- Same reasoning in the other direction: lets the company SELECT policy on
-- project_assignments check project ownership without re-entering projects' RLS.
create or replace function public.owns_project(p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.projects p
    where p.id = p_project_id
      and p.company_id = (select auth.uid())
  );
$$;

-- SECURITY DEFINER functions are privileged; do not leave them callable by anon.
revoke execute on function public.is_assigned_consultant(uuid) from public, anon;
revoke execute on function public.owns_project(uuid)           from public, anon;
grant  execute on function public.is_assigned_consultant(uuid) to authenticated;
grant  execute on function public.owns_project(uuid)           to authenticated;

-- ---------------------------------------------------------------------------
-- Grants — anon has no business touching either table
-- ---------------------------------------------------------------------------

revoke all on public.projects            from anon;
revoke all on public.project_assignments from anon;

grant select, insert, update, delete on public.projects            to authenticated;
grant select, insert, update, delete on public.project_assignments to authenticated;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.projects            enable row level security;
alter table public.project_assignments enable row level security;

-- Policies are scoped `to authenticated`, and zero-argument helpers are wrapped in
-- (select …) so the planner evaluates them once per query rather than once per row.

-- projects -------------------------------------------------------------------

-- `for all` covers SELECT too, so there is deliberately no separate admin
-- SELECT policy.
create policy projects_all_admin on public.projects
  for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy projects_select_company on public.projects
  for select to authenticated
  using (
    (select public.current_app_role()) = 'company'
    and company_id = (select auth.uid())
  );

-- Consultants are read-only: this SELECT policy and no write policy at all.
create policy projects_select_consultant on public.projects
  for select to authenticated
  using (
    (select public.current_app_role()) = 'consultant'
    and public.is_assigned_consultant(id)
  );

create policy projects_insert_company on public.projects
  for insert to authenticated
  with check (
    (select public.current_app_role()) = 'company'
    and company_id = (select auth.uid())
  );

-- `with check` is the important half: `using` alone would let a company edit one of
-- its rows and set company_id to someone else, moving it out of its own visibility.
create policy projects_update_company on public.projects
  for update to authenticated
  using (
    (select public.current_app_role()) = 'company'
    and company_id = (select auth.uid())
  )
  with check (
    (select public.current_app_role()) = 'company'
    and company_id = (select auth.uid())
  );

create policy projects_delete_company on public.projects
  for delete to authenticated
  using (
    (select public.current_app_role()) = 'company'
    and company_id = (select auth.uid())
  );

-- project_assignments --------------------------------------------------------

-- Only admins create or remove assignments.
create policy project_assignments_all_admin on public.project_assignments
  for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy project_assignments_select_consultant on public.project_assignments
  for select to authenticated
  using (
    (select public.current_app_role()) = 'consultant'
    and consultant_id = (select auth.uid())
  );

create policy project_assignments_select_company on public.project_assignments
  for select to authenticated
  using (
    (select public.current_app_role()) = 'company'
    and public.owns_project(project_id)
  );
