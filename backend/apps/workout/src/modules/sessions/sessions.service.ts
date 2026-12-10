import { randomUUID } from 'node:crypto';
import { HttpException } from '@nestjs/common';
import { and, eq, gt, inArray, lte, sql } from 'drizzle-orm';
import type { Database, Orm } from '../../database.js';
import { reject, uuid, validEvent } from '../../contract.js';
import { outboxEvents, workoutIdempotency, workoutOccurrences, workoutSessions, type SessionStatus } from '../../schema.js';

// Sessions use Drizzle for every statement (T70); behaviour and responses are unchanged.
type Status = SessionStatus;
type SessionRow = typeof workoutSessions.$inferSelect;
const ACTIVE: Status[] = ['SCHEDULED', 'STARTED', 'PAUSED', 'COMPLETED', 'PARTIALLY_COMPLETED'];

const document = (row: SessionRow) => ({
  id: row.id, ...(row.occurrenceId ? { occurrenceId: row.occurrenceId } : {}), ...(row.planId ? { planId: row.planId } : {}),
  status: row.status, timeZone: row.timeZone, plannedSnapshot: row.plannedSnapshot, observationSnapshot: row.observationSnapshot,
  ...(row.reviewSnapshot ? { reviewSnapshot: row.reviewSnapshot } : {}),
  ...(row.startedAt ? { startedAt: row.startedAt.toISOString() } : {}), ...(row.pausedAt ? { pausedAt: row.pausedAt.toISOString() } : {}),
  ...(row.completedAt ? { completedAt: row.completedAt.toISOString() } : {}),
  version: row.version, createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString(),
});

const allowed: Record<Status, Status[]> = {
  SCHEDULED: ['STARTED', 'SKIPPED', 'ABANDONED'], STARTED: ['PAUSED', 'COMPLETED', 'PARTIALLY_COMPLETED', 'ABANDONED'],
  PAUSED: ['STARTED', 'ABANDONED'], COMPLETED: [], PARTIALLY_COMPLETED: [], SKIPPED: [], ABANDONED: [],
};

export async function sessionEvent(orm: Orm, row: SessionRow) {
  const event = {
    id: randomUUID(), type: 'workout.session.changed.v1', producer: 'workout', schemaVersion: 1, occurredAt: new Date().toISOString(),
    aggregateId: row.id, aggregateVersion: row.version, correlationId: randomUUID(),
    data: {
      sessionId: row.id, userId: row.ownerUserId, ...(row.occurrenceId ? { occurrenceId: row.occurrenceId } : {}), status: row.status, timeZone: row.timeZone,
      ...(row.startedAt ? { startedAt: row.startedAt.toISOString() } : {}), ...(row.pausedAt ? { pausedAt: row.pausedAt.toISOString() } : {}),
      ...(row.completedAt ? { completedAt: row.completedAt.toISOString() } : {}),
    },
  };
  if (!validEvent(event)) throw Error('Invalid Workout session event');
  await orm.insert(outboxEvents).values({
    eventId: event.id, type: event.type, schemaVersion: event.schemaVersion, aggregateId: event.aggregateId, aggregateVersion: event.aggregateVersion,
    occurredAt: new Date(event.occurredAt), correlationId: event.correlationId, payload: event, traceparent: null,
  });
}

export function sessionTransition(from: Status, to: Status) {
  if (!allowed[from].includes(to)) throw new HttpException({ code: 'SESSION_INVALID_TRANSITION', detail: `${from} → ${to}` }, 409);
}
export type { SessionStatus };

export class Sessions {
  constructor(private readonly db: Database, private readonly now = () => new Date()) {}

  private async row(orm: Orm, owner: string, id: string, lock = false): Promise<SessionRow> {
    const query = orm.select().from(workoutSessions).where(and(eq(workoutSessions.ownerUserId, owner), eq(workoutSessions.id, id)));
    const [row] = lock ? await query.for('update') : await query;
    if (!row) reject(404, 'NOT_FOUND');
    return row;
  }

  async get(owner: string, id: string, orm: Orm = this.db.orm): Promise<Record<string, unknown>> {
    if (!uuid.test(id)) reject(400, 'BAD_REQUEST');
    return document(await this.row(orm, owner, id));
  }

  async start(owner: string, key: string, occurrenceId: string): Promise<Record<string, unknown>> {
    if (!uuid.test(occurrenceId)) reject(400, 'BAD_REQUEST');
    const digest = JSON.stringify({ occurrenceId });
    const operation = 'session:start';
    return this.db.transaction(async ({ orm }) => {
      await orm.execute(sql`SELECT pg_advisory_xact_lock(73021, hashtext(${owner}))`);
      await orm.execute(sql`SELECT pg_advisory_xact_lock(73022, hashtext(${owner}))`);
      const idempotency = and(eq(workoutIdempotency.ownerUserId, owner), eq(workoutIdempotency.operation, operation), eq(workoutIdempotency.key, key));
      const [replay] = await orm.select({ fingerprint: workoutIdempotency.fingerprint, response: workoutIdempotency.response })
        .from(workoutIdempotency).where(and(idempotency, gt(workoutIdempotency.expiresAt, sql`now()`)));
      if (replay) {
        if (replay.fingerprint !== digest) reject(409, 'IDEMPOTENCY_CONFLICT');
        return replay.response as Record<string, unknown>;
      }
      const [occurrence] = await orm.select().from(workoutOccurrences)
        .where(and(eq(workoutOccurrences.ownerUserId, owner), eq(workoutOccurrences.id, occurrenceId)));
      if (!occurrence) reject(404, 'NOT_FOUND');
      if (occurrence.status !== 'SCHEDULED') reject(409, 'OCCURRENCE_NOT_ACTIVE');
      const [existing] = await orm.select().from(workoutSessions).where(and(eq(workoutSessions.ownerUserId, owner),
        eq(workoutSessions.occurrenceId, occurrenceId), inArray(workoutSessions.status, ACTIVE)));
      // A session is trained on its own day (in its time zone). One already running may be continued later.
      if (!existing || existing.status === 'SCHEDULED') {
        const dateOf = (at: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: occurrence.timeZone }).format(at);
        const today = dateOf(this.now());
        if (today < dateOf(new Date(occurrence.startsAt)) || today > dateOf(new Date(occurrence.endsAt))) reject(409, 'OCCURRENCE_NOT_TODAY');
      }
      if (existing) {
        if (existing.status === 'SCHEDULED') {
          const started = this.now();
          await orm.update(workoutSessions).set({ status: 'STARTED', startedAt: started, updatedAt: started, version: sql`${workoutSessions.version}+1` })
            .where(and(eq(workoutSessions.ownerUserId, owner), eq(workoutSessions.id, existing.id)));
          return this.get(owner, existing.id, orm);
        }
        return document(existing);
      }
      const id = randomUUID(), now = this.now();
      const snapshot = occurrence.planSnapshot as { planId: string };
      await orm.insert(workoutSessions).values({
        id, ownerUserId: owner, occurrenceId: occurrence.id, planId: snapshot.planId, status: 'STARTED', timeZone: occurrence.timeZone,
        plannedSnapshot: occurrence.planSnapshot, observationSnapshot: {}, startedAt: now,
      });
      const result = await this.get(owner, id, orm);
      await sessionEvent(orm, await this.row(orm, owner, id));
      await orm.delete(workoutIdempotency).where(and(idempotency, lte(workoutIdempotency.expiresAt, sql`now()`)));
      await orm.insert(workoutIdempotency).values({ ownerUserId: owner, operation, key, fingerprint: digest, response: result });
      return result;
    });
  }

  async update(owner: string, id: string, version: number, status: Status, observation?: unknown) {
    return this.db.transaction(async ({ orm }) => {
      await orm.execute(sql`SELECT pg_advisory_xact_lock(73021, hashtext(${owner}))`);
      const row = await this.row(orm, owner, id, true);
      if (row.version !== version) reject(412, 'VERSION_MISMATCH');
      sessionTransition(row.status, status);
      const now = this.now();
      const started = status === 'STARTED' && row.status === 'PAUSED' ? row.startedAt : status === 'STARTED' ? now : row.startedAt;
      await orm.update(workoutSessions).set({
        status, ...(observation ? { observationSnapshot: observation } : {}), startedAt: started,
        pausedAt: status === 'PAUSED' ? now : null, completedAt: ['COMPLETED', 'PARTIALLY_COMPLETED'].includes(status) ? now : null,
        updatedAt: now, version: sql`${workoutSessions.version}+1`,
      }).where(and(eq(workoutSessions.ownerUserId, owner), eq(workoutSessions.id, id), eq(workoutSessions.version, version)));
      const updated = await this.row(orm, owner, id);
      await sessionEvent(orm, updated);
      return document(updated);
    });
  }
}
