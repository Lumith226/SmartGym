import {
  ForbiddenException,
  Inject,
  Injectable,
  SetMetadata,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtError, verifyJwt, type JwtClaims, type KeyResolver } from './jwt.js';

export const INTERNAL_ISSUER = 'smartgym-internal';
export const INTERNAL_TOKEN_MAX_LIFETIME_SECONDS = 300;
export const INTERNAL_AUTH_OPTIONS = Symbol('SMARTGYM_INTERNAL_AUTH_OPTIONS');
export const SCOPES_KEY = 'smartgym:scopes';

export interface InternalAuthOptions {
  /** This service's name; tokens must carry it as `aud`. */
  audience: string;
  resolveKey: KeyResolver;
}

/** Scopes the caller must hold, e.g. `@Scopes('plans:read')`. All listed scopes are required. */
export const Scopes = (...scopes: string[]) => SetMetadata(SCOPES_KEY, scopes);

export interface InternalCaller {
  /** The calling service (`sub`). */
  service: string;
  /** The end user the call is made for (`act.sub`), when there is one. */
  userId?: string;
  scopes: string[];
}

export function callerFrom(claims: JwtClaims): InternalCaller {
  const scopes = typeof claims.scope === 'string' ? claims.scope.split(' ').filter(Boolean) : [];
  const userId = claims.act && typeof claims.act.sub === 'string' ? claims.act.sub : undefined;
  return { service: claims.sub, userId, scopes };
}

type GuardedRequest = { headers: Record<string, string | string[] | undefined>; internalCaller?: InternalCaller };

/**
 * Accepts only internal JWTs (ADR 0029): issuer `smartgym-internal`, audience this
 * service, lifetime <= 5 minutes, and every scope required by `@Scopes`.
 * The verified caller is attached to the request as `internalCaller`.
 */
@Injectable()
export class InternalJwtGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(INTERNAL_AUTH_OPTIONS) private readonly options: InternalAuthOptions,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<GuardedRequest>();
    const header = request.headers.authorization;
    if (typeof header !== 'string' || !header.startsWith('Bearer ')) throw new UnauthorizedException({ code: 'UNAUTHENTICATED' });
    let claims: JwtClaims;
    try {
      claims = await verifyJwt(header.slice(7), this.options.resolveKey, {
        issuer: INTERNAL_ISSUER,
        audience: this.options.audience,
        maxLifetimeSeconds: INTERNAL_TOKEN_MAX_LIFETIME_SECONDS,
      });
    } catch (error) {
      if (error instanceof JwtError && error.reason === 'KEYS_UNAVAILABLE') {
        throw new UnauthorizedException({ code: 'AUTH_KEYS_UNAVAILABLE' });
      }
      throw new UnauthorizedException({ code: 'UNAUTHENTICATED' });
    }
    const caller = callerFrom(claims);
    const required = this.reflector.getAllAndOverride<string[] | undefined>(SCOPES_KEY, [context.getHandler(), context.getClass()]) ?? [];
    if (required.some(scope => !caller.scopes.includes(scope))) throw new ForbiddenException({ code: 'INSUFFICIENT_SCOPE' });
    request.internalCaller = caller;
    return true;
  }
}
