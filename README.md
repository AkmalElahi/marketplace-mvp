# Mini Marketplace — RLS + NestJS endpoint + n8n workflow

Companies submit projects; consultants are assigned to the projects they may see.
Three roles: `company`, `consultant`, `admin`.

```
db/
  001_schema.sql        tables, enums, indexes
  002_policies.sql      helper functions, grants, RLS policies
  003_seed.sql          fixture projects + assignments
api/                    NestJS: GET /projects
  scripts/seed-users.ts creates the 4 fixture auth users with roles
n8n/
  new-project-submitted.json   the workflow
  README.md                    import + credential setup, curl examples
```

## Setup

Needs Node 22 (`.nvmrc` included) and a Supabase project.

**1. Keys.** In *Project Settings → API Keys*, create a publishable and a secret key.
This uses the current `sb_publishable_…` / `sb_secret_…` format; the legacy
`anon` / `service_role` keys are deprecated at the end of 2026.

```bash
cp api/.env.example api/.env    # fill in the values
cd api && npm install
```

**2. Schema.** Run `db/001_schema.sql` then `db/002_policies.sql` in the SQL editor.

**3. Users and fixtures.** `npm run seed:users` from `api/`, then run `db/003_seed.sql`.
It fails loudly if the users are missing.

That gives:

| user | sees |
|---|---|
| `company-a@example.test` | Alpha, Beta |
| `company-b@example.test` | Gamma |
| `consultant-x@example.test` | Alpha only (assigned) |
| `admin@example.test` | all three |
| anonymous | nothing |

Beta is the useful case: same company as Alpha, but no assignment, so the consultant
must not see it. Assignment grants visibility, not company.

## Running

```bash
cd api && npm run start:dev
```

```bash
curl -i localhost:3000/projects                                    # 401 missing_token
curl -i -H 'Authorization: Bearer garbage' localhost:3000/projects # 401 invalid_token, not 500
curl -s -H "Authorization: Bearer $TOKEN" localhost:3000/projects | jq
```

For `$TOKEN`, sign a fixture user in with `signInWithPassword` and the publishable key,
then read `session.access_token`.

## Authorization

Two layers, either of which would scope results correctly on its own.

**RLS.** The API builds a per-request Supabase client carrying the caller's JWT, so
Postgres evaluates every policy as that user (`api/src/supabase/supabase.service.ts`).
This is what makes the publishable key safe to hold: a caller hitting PostgREST
directly, bypassing this API entirely, still only sees their own rows.

**The service.** `buildScopedQuery` re-applies the same rule as an explicit filter —
companies on `company_id`, consultants via a `project_assignments!inner` join, admins
unfiltered (`api/src/projects/projects.service.ts`).

The API only ever reads `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. Putting the
secret key in the publishable slot would silently disable RLS, since that key bypasses
policies.

Role comes from `app_metadata.role`, readable in SQL as
`auth.jwt() -> 'app_metadata' ->> 'role'`. Only the secret key can write it;
`user_metadata` is user-editable and would let a consultant make themselves admin.

Two policy details worth knowing: `is_assigned_consultant()` is `SECURITY DEFINER`
because the consultant policy on `projects` reads `project_assignments`, whose policy
reads back from `projects` — mutual recursion. And `WITH CHECK` on the company update
policy is what stops a company reassigning `company_id` to someone else, moving a row
out of its own visibility; `USING` alone would allow it.

Auth failures:

| condition | response |
|---|---|
| no `Authorization` header, or not `Bearer <token>` | 401 `missing_token` |
| malformed, bad signature, expired, or wrong audience | 401 `invalid_token` |
| valid token, no recognised role | 403 `role_not_provisioned` |
| valid token, role not allowed on the route | 403 `forbidden_role` |

JWTs are verified with `supabase.auth.getClaims()`, which checks the signature against
the project's cached JWKS locally rather than calling the auth server per request.

## Tests

```bash
cd api && npm test
```

`projects.service.spec.ts` asserts the filter built for each role, with no database
involved — so it shows the endpoint stays scoped even with the RLS policies absent.

## Assumptions

1. `company_id` is the company user's `auth.users.id` directly — the brief defines a
   company's projects as those where `company_id` "matches their own user id", so there
   is no separate companies table.
2. Role is read from JWT `app_metadata`, not `user_metadata`, since the latter is
   user-writable and would allow self-promotion to admin.
3. Consultants are read-only on assigned projects; only admins create or remove
   assignments.
4. The n8n webhook is a trusted internal caller: it uses the secret key, which
   **bypasses RLS entirely**, so its payload validation is the only authorization
   boundary on that path — hence validation before insert, and a Header Auth credential
   on the webhook itself.
5. `status` is an enum defaulting to `submitted`, with no transition rules, as none were
   specified. The policies have not been run against a live database, so their runtime
   behaviour is unverified.
