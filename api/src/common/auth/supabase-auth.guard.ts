import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { SupabaseService } from '../../supabase/supabase.service';
import { AuthUser, isAppRole, RequestWithUser } from './auth-user';

/**
 * Verifies the caller's Supabase JWT via `auth.getClaims()`, which checks the
 * signature against the project's cached JWKS. Every failure path yields 401 or
 * 403 — never an unhandled error.
 */
@Injectable()
export class SupabaseAuthGuard implements CanActivate {
  private readonly logger = new Logger(SupabaseAuthGuard.name);

  constructor(private readonly supabase: SupabaseService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const token = this.extractBearerToken(request);

    const claims = await this.verify(token);

    // A token minted for another audience is not valid here even if it verifies.
    const audience = claims.aud;
    const audienceOk = Array.isArray(audience)
      ? audience.includes('authenticated')
      : audience === 'authenticated';
    if (!audienceOk) {
      throw new UnauthorizedException({
        code: 'invalid_token',
        message: 'Token audience is not valid for this API.',
      });
    }

    if (typeof claims.exp === 'number' && claims.exp * 1000 <= Date.now()) {
      throw new UnauthorizedException({
        code: 'invalid_token',
        message: 'Token has expired.',
      });
    }

    // app_metadata is writable only with the secret key. user_metadata is
    // user-editable and must never be trusted for authorization.
    const appMetadata = claims.app_metadata as Record<string, unknown> | undefined;
    const role = appMetadata?.role;

    if (!isAppRole(role)) {
      // Genuine token, so 403 (authenticated but not authorized), not 401.
      throw new ForbiddenException({
        code: 'role_not_provisioned',
        message: 'Account has no valid marketplace role assigned.',
      });
    }

    const user: AuthUser = { id: String(claims.sub), role, accessToken: token };
    request.user = user;
    return true;
  }

  private extractBearerToken(request: RequestWithUser): string {
    const header = request.headers?.authorization;
    const raw = Array.isArray(header) ? header[0] : header;

    if (!raw || typeof raw !== 'string') {
      throw new UnauthorizedException({
        code: 'missing_token',
        message: 'Authorization header is required.',
      });
    }

    const [scheme, ...rest] = raw.trim().split(/\s+/);
    const token = rest.join('');

    if (scheme?.toLowerCase() !== 'bearer' || token === '') {
      throw new UnauthorizedException({
        code: 'missing_token',
        message: 'Authorization header must be in the form: Bearer <token>.',
      });
    }

    return token;
  }

  private async verify(token: string): Promise<Record<string, unknown>> {
    let claims: Record<string, unknown> | undefined;

    // Wraps only the verification call, so a deliberate 403 above cannot be caught
    // here and downgraded to a 401.
    try {
      const { data, error } = await this.supabase.verifier().auth.getClaims(token);
      if (error) {
        this.logger.debug(`Token verification failed: ${error.message}`);
      } else {
        claims = data?.claims as Record<string, unknown> | undefined;
      }
    } catch (cause) {
      // Malformed tokens can throw rather than return an error.
      this.logger.debug(`Token verification threw: ${String(cause)}`);
    }

    if (!claims || typeof claims.sub !== 'string') {
      throw new UnauthorizedException({
        code: 'invalid_token',
        message: 'Authorization token is invalid.',
      });
    }

    return claims;
  }
}
