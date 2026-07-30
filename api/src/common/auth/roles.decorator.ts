import { SetMetadata } from '@nestjs/common';
import { AppRole } from './auth-user';

export const ROLES_KEY = 'marketplace:roles';

/** Restricts a route to the listed roles. Enforced by RolesGuard. */
export const Roles = (...roles: AppRole[]) => SetMetadata(ROLES_KEY, roles);
