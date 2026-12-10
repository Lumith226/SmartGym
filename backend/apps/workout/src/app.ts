import { X509Certificate } from 'node:crypto';
import { readFileSync } from 'node:fs';
import 'reflect-metadata';
import { CanActivate, Catch, ExceptionFilter, ExecutionContext, HttpException, type ArgumentsHost } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Logger, purgeRows, userPurgeMiddleware } from '@smartgym/common';
import { randomUUID } from 'node:crypto';
import { authenticate, verifyCaller, type AuthConfig, type WorkoutRequest } from './auth.js';
import type { Database } from './database.js';
import type { CatalogClient } from './modules/plans/catalog-client.js';
import { Programs } from './modules/programs/programs.service.js';
import { Plans } from './modules/plans/plans.service.js';
import { Schedules } from './modules/scheduling/schedules.service.js';
import { ScheduleChanges } from './modules/scheduling/schedule-changes.service.js';
import type { Response } from './modules/workout-http.js';
import { WorkoutModule } from './app.module.js';

// Account-deletion saga (T72): children before parents, every row the user owns.
const PURGE = [
  { label: 'workout_sessions', sql: 'DELETE FROM workout_sessions WHERE owner_user_id = $1' },
  { label: 'schedule_conflicts', sql: 'DELETE FROM schedule_conflicts WHERE schedule_id IN (SELECT id FROM workout_schedules WHERE owner_user_id = $1)' },
  { label: 'workout_occurrences', sql: 'DELETE FROM workout_occurrences WHERE owner_user_id = $1' },
  { label: 'workout_schedules', sql: 'DELETE FROM workout_schedules WHERE owner_user_id = $1' },
  { label: 'workout_plan_items', sql: 'DELETE FROM workout_plan_items WHERE plan_id IN (SELECT id FROM workout_plans WHERE owner_user_id = $1)' },
  { label: 'workout_plans', sql: 'DELETE FROM workout_plans WHERE owner_user_id = $1' },
  { label: 'workout_programs', sql: 'DELETE FROM workout_programs WHERE owner_user_id = $1' },
  { label: 'workout_idempotency', sql: 'DELETE FROM workout_idempotency WHERE owner_user_id = $1' },
];

const selfProbeFingerprint = process.env.SMARTGYM_SELF_PROBE === 'true'
  ? new X509Certificate(readFileSync('/run/secrets/client.crt')).fingerprint256 : undefined;

@Catch()
class Problems implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    const invalidJson = error && typeof error === 'object' && 'type' in error && ['entity.parse.failed', 'entity.too.large'].includes(String(error.type));
    const status = error instanceof HttpException ? error.getStatus() : invalidJson ? 400 : 503;
    const payload = error instanceof HttpException ? error.getResponse() : undefined;
    const code = payload && typeof payload === 'object' && 'code' in payload ? payload.code : status >= 500 ? 'WORKOUT_UNAVAILABLE' : 'BAD_REQUEST';
    res.status(status).json({ type: 'about:blank', title: 'Chưa thể xử lý chương trình tập', status, code, requestId: randomUUID(),
      ...(payload && typeof payload === 'object' && 'detail' in payload && typeof payload.detail === 'string' ? { detail: payload.detail } : {}) });
  }
}

export async function createWorkoutApp(db: Database, auth: AuthConfig, catalog: CatalogClient, now = () => new Date()) {
  const plans = new Plans(db, catalog);
  const schedules = new Schedules(db, now);
  const changes = new ScheduleChanges(db, now);
  const programs = new Programs(db, plans, now);
  class OwnerGuard implements CanActivate {
    async canActivate(context: ExecutionContext) {
      const req = context.switchToHttp().getRequest<WorkoutRequest>();
      req.actor = await authenticate(req, auth);
      return true;
    }
  }
  class ProbeGuard implements CanActivate {
    async canActivate(context: ExecutionContext) {
      const req = context.switchToHttp().getRequest<WorkoutRequest>();
      if (process.env.SMARTGYM_SELF_PROBE === 'true' && req.socket.authorized && req.socket.remoteAddress === '127.0.0.1' && req.socket.getPeerCertificate().fingerprint256 === selfProbeFingerprint) return true;
      await verifyCaller(req, auth);
      return true;
    }
  }
  class ProgressGuard implements CanActivate {
    async canActivate(context:ExecutionContext){const req=context.switchToHttp().getRequest<WorkoutRequest>();req.actor=await authenticate(req,auth,'progress');return true;}
  }

  const appModule = WorkoutModule.register(db, plans, schedules, changes, programs, OwnerGuard, ProgressGuard, ProbeGuard);

  const httpsOptions = { ...auth.tls, requestCert: true, rejectUnauthorized: true, minVersion: 'TLSv1.2' as const };
  const app = await NestFactory.create<NestExpressApplication>(appModule, { bufferLogs: true, bodyParser: false, httpsOptions });
  app.useLogger(app.get(Logger));
  app.use((_req: unknown, res: Response, next: () => void) => { res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Content-Type-Options', 'nosniff'); next(); });
  app.use(userPurgeMiddleware('workout', auth.verifier, userId => purgeRows(action => db.transaction(action), PURGE, userId)));
  app.useBodyParser('json', { limit: '64kb' });
  app.useGlobalFilters(new Problems());
  return app;
}
