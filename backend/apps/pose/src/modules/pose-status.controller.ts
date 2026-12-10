import { CanActivate, Controller, Get, Query, SetMetadata, UseGuards, type Type } from '@nestjs/common';
import type { Database } from '../database.js';
import type { Storage } from './analysis/storage.js';
import { modelOf, models, reject } from '../contract.js';
import type { EngineHttp } from '../engine.js';

export function createPoseStatusControllers(db: Database, storage: Storage, consent: string, enabled: boolean, engine: EngineHttp | undefined, Guard: Type<CanActivate>) {
  @Controller()
  @UseGuards(Guard)
  class PoseStatusController {
    @Get('health/live') @SetMetadata('pose-caller', 'service') live() { return { status: 'live' }; }

    @Get('health/ready') @SetMetadata('pose-caller', 'service') async ready() {
      if (!(await db.query('SELECT 1 FROM pose_migrations WHERE version=3')).rows.length) reject(503, 'SCHEMA_NOT_READY');
      await storage.ready(); return { status: 'ready' };
    }

    @Get('api/v1/admin/pose/stats') @SetMetadata('pose-caller', 'admin') async adminStats() {
      const row = (await db.query<Record<string, string>>(`
        SELECT
          (SELECT count(*)::text FROM pose_jobs) AS total_jobs,
          (SELECT count(*)::text FROM pose_jobs WHERE status='SUCCEEDED') AS succeeded_jobs,
          (SELECT count(*)::text FROM pose_jobs WHERE status='FAILED') AS failed_jobs,
          (SELECT count(*)::text FROM pose_live_sessions) AS total_live,
          (SELECT count(*)::text FROM pose_live_sessions WHERE status='COMPLETED') AS completed_live,
          (SELECT count(*)::text FROM pose_results WHERE expires_at > now()) AS active_results,
          (SELECT count(*)::text FROM pose_results WHERE completed_at >= now() - interval '7 days') AS results_7d,
          (SELECT count(*)::text FROM pose_results WHERE completed_at >= now() - interval '30 days') AS results_30d
      `)).rows[0];
      const daily = (await db.query<{ date: string; count: number }>(`
        SELECT to_char((created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, 'YYYY-MM-DD') AS date, count(*)::int AS count
        FROM (SELECT created_at FROM pose_jobs UNION ALL SELECT created_at FROM pose_live_sessions) AS s WHERE created_at >= now() - interval '366 days' GROUP BY 1 ORDER BY 1`)).rows;
      return {
        totalJobs: Number(row?.total_jobs ?? 0),
        succeededJobs: Number(row?.succeeded_jobs ?? 0),
        failedJobs: Number(row?.failed_jobs ?? 0),
        totalLiveSessions: Number(row?.total_live ?? 0),
        completedLiveSessions: Number(row?.completed_live ?? 0),
        activeResults: Number(row?.active_results ?? 0),
        resultsLast7Days: Number(row?.results_7d ?? 0),
        resultsLast30Days: Number(row?.results_30d ?? 0),
        daily,
      };
    }

    @Get('api/v1/pose/capabilities') @SetMetadata('pose-caller', 'service') capabilities(@Query() query: Record<string, unknown>) {
      if (Object.keys(query).some(k => k !== 'exerciseId') || (query.exerciseId !== undefined && typeof query.exerciseId !== 'string')) reject(400, 'BAD_REQUEST');
      const selected = query.exerciseId === undefined ? models : [modelOf(query.exerciseId as string)];
      return { consentVersion: consent, items: selected.map(m => ({ exerciseId: m.catalogId, modelVersion: 'ST-GCNpp-V4', uploadEnabled: enabled,
        liveEnabled: !!engine, uploadRepCounting: false, liveRepCounting: !!engine, formFeedback: true,
        limitations: ['Whole-video V4 chưa có số rep.'] })) };
    }
  }

  return { PoseStatusController };
}
