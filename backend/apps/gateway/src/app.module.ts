import { Inject, Injectable, Module, RequestMethod, type MiddlewareConsumer, type NestMiddleware, type NestModule } from '@nestjs/common';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { HealthModule, loggerModule } from '@smartgym/common';
import { GATEWAY_CONFIG, type GatewayConfig, type GatewayTls } from './config.js';
import { UpstreamProxy } from './proxy.js';

export const GATEWAY_TLS = Symbol('SMARTGYM_GATEWAY_TLS');
const OWN_ROUTES = new Set(['/health/live', '/health/ready']);

/** Everything except the gateway's own health endpoints goes to the upstream. */
@Injectable()
export class ProxyMiddleware implements NestMiddleware {
  constructor(@Inject(UpstreamProxy) private readonly proxy: UpstreamProxy) {}

  use(req: IncomingMessage, res: ServerResponse, next: () => void): void {
    const path = (req.url ?? '').split('?')[0];
    if (req.method === 'GET' && OWN_ROUTES.has(path)) { next(); return; }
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
