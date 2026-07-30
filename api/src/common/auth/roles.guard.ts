import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AppRole, RequestWithUser } from './auth-user';
import { ROLES_KEY } from './roles.decorator';

/** Route-level role allow-list. Runs after SupabaseAuthGuard. */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<AppRole[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!required || required.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const user = request.user;

    // No user means the guards were wired in the wrong order — deny, don't fall open.
    if (!user || !required.includes(user.role)) {
      throw new ForbiddenException({
        code: 'forbidden_role',
        message: 'Your role does not have access to this resource.',
      });
    }

    return true;
  }
}
