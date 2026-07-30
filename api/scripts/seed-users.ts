/**
 * Creates the four fixture users, each with its role in app_metadata — writable
 * only with the secret key, which is why the role lives there rather than in
 * user_metadata. Idempotent. Run with `npm run seed:users`, then db/003_seed.sql.
 */
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { config as loadEnv } from 'dotenv';
import { resolve } from 'node:path';

loadEnv({ path: resolve(__dirname, '../.env'), quiet: true });

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SECRET_KEY = process.env.SUPABASE_SECRET_KEY;

// Local test accounts; shared password so you can sign in and mint a token to curl with.
const TEST_PASSWORD = process.env.TEST_USER_PASSWORD ?? 'marketplace-test-pw-1';

const FIXTURES = [
  { email: 'company-a@example.test', role: 'company' },
  { email: 'company-b@example.test', role: 'company' },
  { email: 'consultant-x@example.test', role: 'consultant' },
  { email: 'admin@example.test', role: 'admin' },
] as const;

function requireEnv(): { url: string; secretKey: string } {
  const missing: string[] = [];
  if (!SUPABASE_URL) missing.push('SUPABASE_URL');
  if (!SUPABASE_SECRET_KEY) missing.push('SUPABASE_SECRET_KEY');

  if (missing.length > 0) {
    console.error(
      `Missing ${missing.join(', ')}.\n` +
        `Set them in api/.env (copy api/.env.example). The secret key is at\n` +
        `Supabase → Project Settings → API Keys → secret key (sb_secret_…).`,
    );
    process.exit(1);
  }

  return { url: SUPABASE_URL as string, secretKey: SUPABASE_SECRET_KEY as string };
}

async function findUserByEmail(
  admin: SupabaseClient,
  email: string,
): Promise<User | undefined> {
  const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
  if (error) throw new Error(`listUsers failed: ${error.message}`);

  return data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
}

async function main(): Promise<void> {
  const { url, secretKey } = requireEnv();

  const admin = createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  console.log(`Seeding ${FIXTURES.length} users into ${url}\n`);

  for (const { email, role } of FIXTURES) {
    const existing = await findUserByEmail(admin, email);

    if (existing) {
      const { data, error } = await admin.auth.admin.updateUserById(existing.id, {
        password: TEST_PASSWORD,
        app_metadata: { role },
      });
      if (error) throw new Error(`Failed to update ${email}: ${error.message}`);
      console.log(`  updated  ${email.padEnd(28)} role=${role.padEnd(11)} id=${data.user.id}`);
      continue;
    }

    const { data, error } = await admin.auth.admin.createUser({
      email,
      password: TEST_PASSWORD,
      email_confirm: true,
      app_metadata: { role },
    });
    if (error) throw new Error(`Failed to create ${email}: ${error.message}`);
    console.log(`  created  ${email.padEnd(28)} role=${role.padEnd(11)} id=${data.user.id}`);
  }

  console.log(`\nAll users have password: ${TEST_PASSWORD}`);
  console.log('Next: run db/003_seed.sql in the Supabase SQL editor.');
}

main().catch((error: unknown) => {
  console.error(`\nSeeding failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
