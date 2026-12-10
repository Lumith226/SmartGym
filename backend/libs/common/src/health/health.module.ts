import { Controller, Get, Header, Inject, Module, UseGuards, type CanActivate, type DynamicModule, type Type } from '@nestjs/common';
import { HealthCheck, HealthCheckService, HealthIndicatorService, TerminusModule } from '@nestjs/terminus';

/** A readiness probe: resolve when the dependency works, throw (or time out) when it does not. */
export type ReadinessCheck = (signal: AbortSignal) => Promise<unknown>;

export interface HealthOptions {
  /** Dependencies that must work before the service takes traffic, e.g. `{ postgres, redis }`. */
  checks: Record<string, ReadinessCheck>;
  timeoutMs?: number;
  /** Guards for both endpoints, e.g. a service that only answers probes from mTLS callers (T70). */
  guards?: Type<CanActivate>[];
}

export const HEALTH_OPTIONS = Symbol('SMARTGYM_HEALTH_OPTIONS');

/** Runs one check with a deadline. Errors are reduced to a generic message so probes never leak details. */
export async function probe(check: ReadinessCheck, timeoutMs: number): Promise<boolean> {
  const signal = AbortSignal.timeout(timeoutMs);
  try {
    await Promise.race([
      check(signal),
      new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('timeout')), { once: true })),
    ]);
    return true;
  } catch {
    return false;
  }
}

@Controller('health')
export class HealthController {
  constructor(
    @Inject(HealthCheckService) private readonly health: HealthCheckService,
    @Inject(HealthIndicatorService) private readonly indicators: HealthIndicatorService,
    @Inject(HEALTH_OPTIONS) private readonly options: HealthOptions,
  ) {}

  /** Liveness: the process is running. Never checks dependencies, so a database outage does not restart every pod. */
  @Get('live')
  @Header('Cache-Control', 'no-store')
  live(): { status: 'ok' } {
    return { status: 'ok' };
  }

  /** Readiness: 200 when every dependency answers, 503 otherwise. */
  @Get('ready')
  // Same `no-store` as every other SmartGym response, not Terminus' own no-cache header.
  @HealthCheck({ noCache: false })
  @Header('Cache-Control', 'no-store')
  ready() {
    const timeoutMs = this.options.timeoutMs ?? 2000;
    return this.health.check(Object.entries(this.options.checks).map(([name, check]) => async () => {
      const session = this.indicators.check(name);
      return (await probe(check, timeoutMs)) ? session.up() : session.down('unavailable');
    }));
  }
}

@Module({})
export class HealthModule {
  static forRoot(options: HealthOptions): DynamicModule {
    let controller: Type = HealthController;
    if (options.guards?.length) {
      // A subclass carries the guards so the shared controller class stays unguarded.
      @Controller('health')
      class GuardedHealthController extends HealthController {}
      UseGuards(...options.guards)(GuardedHealthController);
      controller = GuardedHealthController;
    }
    return {
      module: HealthModule,
      imports: [TerminusModule.forRoot({ errorLogStyle: 'json', logger: false })],
      controllers: [controller],
      providers: [{ provide: HEALTH_OPTIONS, useValue: options }, ...(options.guards ?? [])],
    };
  }
}
