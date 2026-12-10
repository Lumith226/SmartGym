import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Module, RequestMethod, type MiddlewareConsumer, type NestMiddleware, type NestModule } from '@nestjs/common';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { HealthModule, loggerModule } from '@smartgym/common';
import { GATEWAY_CONFIG, type GatewayConfig, type GatewayTls } from './config.js';
import { UpstreamProxy, problem } from './proxy.js';
import { guardAdminPage, handleAuth, isAuthRoute, refreshBeforeRouting } from './auth/auth.handler.js';
import { handleIdentityAdmin, isIdentityAdminRoute } from './auth/admin.js';
import { handleGoogleAuth } from './auth/google.js';
import { authEnabled, loadAuthConfig } from './auth/identity.js';
import { ServiceRouter } from './routing/service-proxy.js';
import { clientIp } from './auth/http.js';
import { guardMemberAccess } from './auth/page-access.js';
import { RateLimited, rateLimited, throttle } from './rate-limit.js';

export const GATEWAY_TLS = Symbol('SMARTGYM_GATEWAY_TLS');
const OWN_ROUTES = new Set(['/health/live', '/health/ready']);

/**
 * Order: health → refresh (T66) → Gateway auth routes and Google (T80) → routing table (T81)
 * (identity admin routes go to Identity, T83) → /admin page guard → Web.
 */
@Injectable()
export class ProxyMiddleware implements NestMiddleware {
  constructor(@Inject(UpstreamProxy) private readonly proxy: UpstreamProxy,
    @Inject(ServiceRouter) private readonly router: ServiceRouter) {}

  async use(req: IncomingMessage, res: ServerResponse, next: () => void): Promise<void> {
    const path = (req.url ?? '').split('?')[0];
    if (req.method === 'GET' && OWN_ROUTES.has(path)) { next(); return; }
    try {
      if (!req.url?.startsWith('/') || req.url.startsWith('//')) { problem(res, 400, 'BAD_REQUEST', UpstreamProxy.requestId(req)); return; }
      if (path.startsWith('/internal/')) { problem(res, 404, 'NOT_FOUND', UpstreamProxy.requestId(req)); return; }
      if (path.startsWith('/api/')) {
        // Second rate-limit layer (T69): per client IP, stricter for sign-in and Google.
        const ip = clientIp(req);
        await throttle('ip', ip);
        if ((req.method !== 'GET' && path.startsWith('/api/v1/auth/')) || path === '/api/auth/google') await throttle('auth', ip);
      }
      const config = authEnabled() ? await loadAuthConfig() : null;
      if (config) await refreshBeforeRouting(req, res, config, path);
      if (path.startsWith('/api/auth/')) {
        if (!config) { problem(res, 503, 'AUTH_UNAVAILABLE', UpstreamProxy.requestId(req)); return; }
        await handleGoogleAuth(req, res, new URL(req.url, config.webOrigin), config);
        return;
      }
      if (isAuthRoute(path)) { await handleAuth(req, res, config); return; }
      if (await guardMemberAccess(req, res, path)) return;
      if (isIdentityAdminRoute(path)) { await handleIdentityAdmin(req, res, config); return; }
      if (await this.router.http(req, res)) return;
      if (config && await guardAdminPage(req, res, path)) return;
    } catch (error) {
      if (error instanceof RateLimited) { rateLimited(res, error, UpstreamProxy.requestId(req)); return; }
      if (!res.headersSent) problem(res, 503, 'GATEWAY_UNAVAILABLE', randomUUID());
      else res.end();
      return;
    }
    this.proxy.http(req, res);
  }
}

export function appModule(config: GatewayConfig, tls: GatewayTls) {
  const proxy = new UpstreamProxy(config, tls);
  @Module({
    imports: [
      loggerModule({ service: 'gateway' }),
      HealthModule.forRoot({ checks: { web: signal => proxy.probeUpstream(signal) }, timeoutMs: 2000 }),
    ],
    providers: [
      { provide: UpstreamProxy, useValue: proxy },
      { provide: GATEWAY_CONFIG, useValue: config },
      { provide: ServiceRouter, useValue: new ServiceRouter(process.env.BFF_WEB_ORIGIN) },
      ProxyMiddleware,
    ],
    exports: [UpstreamProxy],
  })
  class GatewayModule implements NestModule {
    configure(consumer: MiddlewareConsumer): void {
      consumer.apply(ProxyMiddleware).forRoutes({ path: '{*path}', method: RequestMethod.ALL });
    }
  }
  return GatewayModule;
}
