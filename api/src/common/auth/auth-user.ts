export const APP_ROLES = ['company', 'consultant', 'admin'] as const;

export type AppRole = (typeof APP_ROLES)[number];

export function isAppRole(value: unknown): value is AppRole {
  return typeof value === 'string' && (APP_ROLES as readonly string[]).includes(value);
}

/** The authenticated caller, as resolved by SupabaseAuthGuard. `accessToken` is
 *  carried so the projects service can query Postgres as this user. */
export interface AuthUser {
  id: string;
  role: AppRole;
  accessToken: string;
}

export interface RequestWithUser {
  headers: Record<string, string | string[] | undefined>;
  user?: AuthUser;
}
