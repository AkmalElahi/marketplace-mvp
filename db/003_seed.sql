-- 003_seed.sql — deterministic fixture data.
-- Run AFTER `npm run seed:users` (api/scripts/seed-users.ts), which creates the four
-- auth users this script looks up by email.
--
-- Resulting visibility once the policies in 002_policies.sql are in effect:
--   company-a    → 2 projects (Alpha, Beta)
--   company-b    → 1 project  (Gamma)
--   consultant-x → 1 project  (Alpha, via assignment)
--   admin        → 3 projects
--   anon         → 0 projects
--
-- User ids are looked up by email because GoTrue assigns them at creation time.

delete from public.project_assignments;
delete from public.projects;

insert into public.projects (id, company_id, title, status)
select '11111111-1111-4111-8111-111111111111', u.id, 'Alpha — warehouse rollout', 'submitted'
from auth.users u where u.email = 'company-a@example.test';

insert into public.projects (id, company_id, title, status)
select '22222222-2222-4222-8222-222222222222', u.id, 'Beta — ERP migration', 'draft'
from auth.users u where u.email = 'company-a@example.test';

insert into public.projects (id, company_id, title, status)
select '33333333-3333-4333-8333-333333333333', u.id, 'Gamma — retail analytics', 'in_progress'
from auth.users u where u.email = 'company-b@example.test';

-- Assigned to Alpha only: Beta (same company) and Gamma must stay invisible.
insert into public.project_assignments (project_id, consultant_id)
select '11111111-1111-4111-8111-111111111111', u.id
from auth.users u where u.email = 'consultant-x@example.test';

-- Fail loudly rather than leaving a half-seeded database behind.
do $$
declare
  n_projects    int;
  n_assignments int;
begin
  select count(*) into n_projects    from public.projects;
  select count(*) into n_assignments from public.project_assignments;

  if n_projects <> 3 then
    raise exception
      'SEED FAILED: expected 3 projects, got %. Did you run seed-users.ts first?', n_projects;
  end if;

  if n_assignments <> 1 then
    raise exception
      'SEED FAILED: expected 1 assignment, got %. Did you run seed-users.ts first?', n_assignments;
  end if;
end $$;
