import { X509Certificate } from 'node:crypto';
import { readFileSync } from 'node:fs';
import 'reflect-metadata';
import { Catch, HttpException, ArgumentsHost, ExceptionFilter, CanActivate, ExecutionContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { TLSSocket } from 'node:tls';
import { randomUUID } from 'node:crypto';
import { InternalAuthError, Logger, RedisRateLimiter, withServiceLogging, createRedisClient, type RateLimiter } from '@smartgym/common';
import { Config, validateConfig } from './config.js';
import { Database } from './database.js';
import { Identity, denied } from './modules/accounts/identity.service.js';
import { requestContext, correlationId } from './request-context.js';
import { IdentityModule } from './app.module.js';

const selfProbeFingerprint = process.env.SMARTGYM_SELF_PROBE === 'true'
  ? new X509Certificate(readFileSync('/run/secrets/client.crt')).fingerprint256 : undefined;

interface Request { method: string; path: string; headers: Record<string, string | string[] | undefined>; socket: TLSSocket }
interface Response { setHeader(name: string, value: string): void; getHeader?(name: string): number | string | string[] | undefined }

@Catch()
class ProblemFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    let status = error instanceof HttpException ? error.getStatus() : 503;
    // Express JSON parser errors are safe to classify; never return their raw body/message.
    if (!(error instanceof HttpException) && error && typeof error === 'object' && 'type' in error &&
      ['entity.parse.failed','entity.too.large'].includes(String(error.type))) status = 400;
    const data = error instanceof HttpException ? error.getResponse() : null;
    const code = data && typeof data === 'object' && 'code' in data ? String(data.code) :
      status === 503 ? 'SERVICE_UNAVAILABLE' : status === 404 ? 'NOT_FOUND' : 'BAD_REQUEST';
    const response = host.switchToHttp().getResponse();
    response.setHeader('Cache-Control', 'no-store');
    if (status === 429) response.setHeader('Retry-After', '900');
    if (status === 503) response.setHeader('Retry-After', '1');
    response.status(status).type('application/problem+json').json({ type: 'about:blank', title: status === 503 ? 'Identity tạm thời không khả dụng' : 'Không thể thực hiện yêu cầu',
      status, code, requestId: correlationId() });
  }
}
/** Every route needs an internal JWT (ADR 0029, T68); TLS still protects the channel. */
class ServiceGuard implements CanActivate {
  constructor(private readonly config: Config) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    if (!request.socket.encrypted || !request.socket.authorized) denied('UNAUTHENTICATED_SERVICE', 401);
    if (/^\/health\/(live|ready)$/.test(request.path)) { if (process.env.SMARTGYM_SELF_PROBE === 'true' && request.socket.authorized && request.socket.remoteAddress === '127.0.0.1' && request.socket.getPeerCertificate().fingerprint256 === selfProbeFingerprint) return true; }
    const path = request.path, operation = request.method + ' ' + path;
    const gatewayOperations = [
      'POST /api/v1/auth/register', 'POST /api/v1/auth/verification-requests', 'POST /api/v1/auth/password-reset-requests',
      'POST /api/v1/auth/verify-email', 'POST /api/v1/auth/password-reset', 'POST /api/v1/auth/login', 'POST /api/v1/auth/logout', 'POST /api/v1/auth/refresh',
      'GET /api/v1/me', 'PATCH /api/v1/me', 'POST /api/v1/me/password', 'POST /api/v1/me/deletion',
      'GET /api/v1/admin/users', 'POST /api/v1/admin/users', 'GET /api/v1/admin/stats', 'GET /api/v1/admin/identity-audit',
      'POST /internal/v1/identity/sessions/introspect', 'POST /internal/v1/identity/google-login',
    ];
    const adminMutation =
      (request.method === 'PATCH' && /^\/api\/v1\/admin\/users\/[^/]+(?:\/(status|role))?$/.test(path)) ||
      (request.method === 'DELETE' && /^\/api\/v1\/admin\/users\/[^/]+$/.test(path)) ||
      (request.method === 'POST' && /^\/api\/v1\/admin\/users\/[^/]+\/restore$/.test(path));
    const scope = ['GET /health/live','GET /health/ready','GET /internal/v1/identity/jwks'].includes(operation) ? null :
      gatewayOperations.includes(operation) || adminMutation ? 'auth' :
      request.method === 'GET' && /^\/internal\/v1\/identity\/email-deliveries\/[^/]+$/.test(path) ? 'deliveries.read' :
      request.method === 'GET' && /^\/internal\/v1\/identity\/users\/[^/]+\/notification-contact$/.test(path) ? 'contacts.read' : undefined;
    if (scope === undefined) denied('SERVICE_FORBIDDEN', 403);
    try {
      await this.config.verifier.verify(request.headers.authorization, scope ? [scope] : []);
    } catch (error) {
      if (error instanceof InternalAuthError) denied(error.code, error.status);
      throw error;
    }
    if (path.startsWith('/api/') && request.method !== 'GET' &&
      (request.headers.origin !== this.config.webOrigin || request.headers['x-smartgym-csrf'] !== '1')) denied('CSRF_REJECTED', 403);
    return true;
  }
}

export async function createApp(database: Database, supplied: Config, now?: () => Date) {
  const config = validateConfig(supplied);
  // Rate limits live in Redis (T69); tests and local runs without SMARTGYM_REDIS_URL use one per process.
  let limiter: RateLimiter | undefined;
  if (process.env.SMARTGYM_REDIS_URL) {
    const client = createRedisClient({ url: process.env.SMARTGYM_REDIS_URL });
    client.connect().catch(() => undefined);
    limiter = new RedisRateLimiter(client, 'smartgym:identity:rl', false);
  }
  const identity = new Identity(database, { keys: config.keys, webOrigin: config.webOrigin, now, limiter });
  await identity.initialize();

  const appModule = IdentityModule.register(identity);

  const httpsOptions = { ...config.tls, requestCert: true, rejectUnauthorized: true, minVersion: 'TLSv1.2' as const };
  const app = await NestFactory.create<NestExpressApplication>(withServiceLogging(appModule, 'identity'), { bufferLogs: true, bodyParser: false, httpsOptions });
  app.useLogger(app.get(Logger));
  app.use((_req: unknown, res: Response, next: () => void) => {
    const id = String(res.getHeader?.('X-Request-ID') ?? randomUUID()); res.setHeader('X-Request-ID', id); res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Content-Type-Options', 'nosniff');
    requestContext.run(id, next);
  });
  app.useBodyParser('json', { limit: '16kb', strict: true });
  app.useGlobalGuards(new ServiceGuard(config)); app.useGlobalFilters(new ProblemFilter());
  return { app, identity };
}
