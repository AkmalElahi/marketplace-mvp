import { createParamDecorator, ExecutionContext, InternalServerErrorException } from '@nestjs/common';
import { AuthUser, RequestWithUser } from './auth-user';

/** Injects the caller resolved by SupabaseAuthGuard. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthUser => {
    const request = context.switchToHttp().getRequest<RequestWithUser>();

    if (!request.user) {
      throw new InternalServerErrorException(
        'CurrentUser used on a route that is not protected by SupabaseAuthGuard.',
      );
    }

    return request.user;
  },
);
