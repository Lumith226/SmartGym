import { context, propagation } from '@opentelemetry/api';
import { randomUUID } from 'node:crypto';
import type { Database, SqlClient } from '../../database.js';
import { identifier, reject, uuid } from '../admin/admin-contract.js';
import { audit, command, cursorFor, decodeCursor, fingerprint, iso, queryInput } from '../admin/admin-store.js';
import { draftOf, exerciseStats, getOwner, listExercises, resultOf, type Draft, type ExerciseOwner } from './admin-exercise-store.js';
import { getRevision, listRevisions, revisionOf, type RevisionSelection } from '../revisions/admin-revisions.js';
import { pinPublicMedia, publicMediaPath, type PublishedMedia } from '../media/public-media.js';

export type { Draft } from './admin-exercise-store.js';

type Reference = Record<string, unknown> & { id: string; version: number | null };
type PublishedVariant = Reference & { version: number; nameVi: string; notes?: string };
type Pins = { groups: Reference[]; equipment: Reference[]; variants: PublishedVariant[]; media: PublishedMedia[] };

const historyDraft = (document: unknown) => draftOf(document as Parameters<typeof draftOf>[0]);

function requireVersion(row: ExerciseOwner, expected: number) {
  if (row.edit_version !== expected) reject(412, 'VERSION_MISMATCH');
}
async function validateReferences(db: SqlClient, draft: Draft, publish: boolean, mediaOrigin?: string) {
  const secondary = draft.secondaryMuscleIds ?? [];
  if (secondary.some(id => draft.primaryMuscleIds.includes(id))) reject(422, 'OVERLAPPING_MUSCLES');
  const strings = [draft.nameVi, draft.summary, ...draft.instructions, ...(draft.commonMistakes ?? []), draft.nameEn, draft.sourceRef];
  if (strings.some(value => value !== undefined && (!value.trim() || value.includes('\u0000')))) reject(422, 'VALIDATION_ERROR');
  for (const ids of [draft.mediaIds ?? [], draft.variantIds ?? []]) {
    if (new Set(ids).size !== ids.length) reject(422, 'DUPLICATE_REFERENCE');
  }
  const mediaIds = draft.mediaIds ?? [];
  const roles = draft.imageRoles ?? {};
  const roleIds = Object.values(roles);
  if (roles.main && (roles.start || roles.peak) || roles.peak && !roles.start ||
      new Set(roleIds).size !== roleIds.length || roleIds.some(id => !mediaIds.includes(id))) {
    reject(422, 'INVALID_IMAGE_ROLES');
  }
  let media: PublishedMedia[] = [];
  if (publish && mediaIds.length) {
    if (!mediaOrigin) reject(422, 'MEDIA_NOT_APPROVED');
    media = await pinPublicMedia(db, mediaIds);
    if (media.length !== mediaIds.length) reject(422, 'MEDIA_NOT_APPROVED');
    if (media.some(item => roleIds.includes(item.id) && item.kind !== 'IMAGE')) reject(422, 'INVALID_IMAGE_ROLES');
  }
  const suffix = publish ? " AND lifecycle='PUBLISHED' AND current_published_version IS NOT NULL ORDER BY id FOR SHARE" : '';
  const groups = [...draft.primaryMuscleIds, ...secondary];
  const [muscles, equipment] = [
    await db.query<Reference>('SELECT id,current_published_version AS version FROM muscle_groups WHERE id=ANY($1::text[])' + suffix, [groups]),
    await db.query<Reference>('SELECT id,current_published_version AS version FROM equipment WHERE id=ANY($1::text[])' + suffix, [draft.equipmentIds]),
  ];
  if (muscles.rows.length !== groups.length || equipment.rows.length !== draft.equipmentIds.length) reject(422, 'INVALID_TAXONOMY_REFERENCE');
  const variantIds = draft.variantIds ?? [];
  let variants: PublishedVariant[] = [];
  if (publish && variantIds.length) {
    variants = (await db.query<PublishedVariant>(`SELECT v.id,r.version,r.document->>'nameVi' AS "nameVi",r.document->>'notes' AS notes
      FROM exercise_variants v JOIN support_revisions r ON r.variant_id=v.id AND r.version=v.current_published_version
      WHERE v.id=ANY($1::text[]) AND v.exercise_id=$2 AND v.lifecycle='PUBLISHED' ORDER BY v.id FOR SHARE OF v`, [variantIds, draft.id])).rows;
    if (variants.length !== variantIds.length) reject(422, 'VARIANT_NOT_PUBLISHED');
  }
  return { groups: muscles.rows, equipment: equipment.rows, variants, media };
}
async function saveRevision(db: SqlClient, draft: Draft, version: number, actor: string, publication?: { revision: string; pins: Pins; mediaOrigin?: string }) {
  const document = draftOf(draft);
  const { mediaIds: _media, variantIds: _variants, sourceRef: _source, imageRoles, ...publicFields } = document;
  const variants = publication ? (draft.variantIds ?? []).map(id => {
    const variant = publication.pins.variants.find(item => item.id === id)!;
    return { id, nameVi: variant.nameVi, ...(variant.notes ? { notes: variant.notes } : {}) };
  }) : [];
  const media = publication ? (draft.mediaIds ?? []).map(id => {
    const asset = publication.pins.media.find(item => item.id === id)!;
    const role = Object.entries(imageRoles ?? {}).find(([, mediaId]) => mediaId === id)?.[0];
    return {
      kind: asset.kind, altText: asset.altText, ...(asset.credit && { credit: asset.credit }),
      ...(role && { role }),
      url: publication.mediaOrigin + publicMediaPath(id, asset.version),
    };
  }) : [];
  const payload = publication ? { ...publicFields, media, variants, publishedRevision: publication.revision } : document;
  await db.query('INSERT INTO exercise_revisions(exercise_id,version,document,author) VALUES($1,$2,$3,$4)',
    [draft.id, version, JSON.stringify(payload), actor]);
  for (const [rank, ids] of [['PRIMARY', draft.primaryMuscleIds], ['SECONDARY', draft.secondaryMuscleIds ?? []]] as const) {
    for (const group of ids) await db.query('INSERT INTO revision_muscle_groups(exercise_id,version,group_id,rank,support_version) VALUES($1,$2,$3,$4,$5)',
      [draft.id, version, group, rank, publication?.pins.groups.find(item => item.id === group)?.version ?? null]);
  }
  for (const item of draft.equipmentIds) await db.query('INSERT INTO revision_equipment(exercise_id,version,equipment_id,support_version) VALUES($1,$2,$3,$4)',
    [draft.id, version, item, publication?.pins.equipment.find(entry => entry.id === item)?.version ?? null]);
  for (const variant of publication?.pins.variants ?? []) await db.query('INSERT INTO revision_variants VALUES($1,$2,$3,$4)',
    [draft.id, version, variant.id, variant.version]);
  for (const [order, id] of (publication ? draft.mediaIds ?? [] : []).entries()) {
    const asset = publication!.pins.media.find(item => item.id === id)!;
    await db.query('INSERT INTO revision_media(exercise_id,version,media_id,support_version,display_order) VALUES($1,$2,$3,$4,$5)',
      [draft.id, version, id, asset.version, order]);
  }
}
async function appendEvent(db: SqlClient, actor: string, id: string, type: string, version: number, correlationId: string, reason?: string) {
  const revision = 'cms-' + randomUUID(), occurredAt = new Date().toISOString(), eventId = randomUUID();
  const { rows } = await db.query<{ aggregate_version: string }>(`
    INSERT INTO publication_revisions(revision,created_at,exercise_id,entity_version,action,actor,reason)
    VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING aggregate_version`, [revision, occurredAt, id, version, type, actor,reason??null]);
  const aggregateVersion = Number(rows[0].aggregate_version);
  if (!Number.isSafeInteger(aggregateVersion)) throw new Error('Catalog sequence exceeds event range');
  const payload = { id: eventId, type, producer: 'catalog', schemaVersion: 1, aggregateId: 'catalog', aggregateVersion, occurredAt,
    correlationId, data: { exerciseId: id, revision, contentRevision: version, ...(reason ? { reason } : {}) } };
  const traceHeaders: Record<string, string> = {};
  propagation.inject(context.active(), traceHeaders);
  await db.query('INSERT INTO outbox_events(event_id,type,aggregate_version,occurred_at,correlation_id,payload,traceparent) VALUES($1,$2,$3,$4,$5,$6,$7)',
    [eventId, type, aggregateVersion, occurredAt, correlationId, JSON.stringify(payload), traceHeaders.traceparent ?? null]);
  return revision;
}

/** Resolves a library image to the public URL stored for readers; undefined when no media was chosen. */
async function coverFromMedia(db: { query: Database['query'] }, raw: unknown): Promise<{ id: string; url: string } | null | undefined> {
  if (raw === undefined) return undefined;
  if (raw === null || raw === '') return null;
  const id = String(raw);
  if (!/^[a-z][a-z0-9_]{0,79}$/.test(id)) reject(422, 'VALIDATION_ERROR');
  const row = (await db.query<{ v: number }>(`SELECT m.current_published_version AS v FROM media_assets m JOIN support_revisions r ON r.media_id=m.id AND r.version=m.current_published_version
    WHERE m.id=$1 AND m.lifecycle='PUBLISHED' AND r.document->>'kind'='IMAGE' AND r.document->>'rightsStatus'='APPROVED'`, [id])).rows[0];
  if (!row) reject(422, 'COVER_MEDIA_NOT_PUBLISHED');
  return { id, url: publicMediaPath(id, row.v) };
}

/** Optimistic lock: a save made from a stale copy is refused instead of overwriting a newer one. */
async function assertUnchanged(db: { query: Database['query'] }, table: 'program_categories' | 'program_templates', id: string, expected: unknown) {
  if (expected === undefined) return;
  const row = (await db.query<{ updated_at: Date }>(`SELECT updated_at FROM ${table} WHERE id=$1 FOR UPDATE`, [id])).rows[0];
  if (row && new Date(row.updated_at).toISOString() !== expected) reject(409, 'VERSION_CONFLICT');
}

export class AdminCatalog {
  constructor(private readonly db: Database, private readonly mediaOrigin?: string) {}

  async get(id: string) { return resultOf(await getOwner(this.db, id)); }

  stats() { return exerciseStats(this.db); }

  listRevisions(id: string, query: Record<string, unknown>) { return listRevisions(this.db, 'exercise', id, query, historyDraft); }

  async getRevision(id: string, version: number) {
    const row = await getRevision(this.db, 'exercise', id, version);
    return revisionOf(row, historyDraft(row.document));
  }

  list(input: Record<string, unknown>) { return listExercises(this.db, input); }

  async listAudit(input: Record<string, unknown>) {
    const { query, limit } = queryInput(input, ['contentType', 'contentId', 'actorUserId', 'from', 'to', 'cursor', 'limit']);
    if ((query.contentType !== undefined && !['exercise', 'muscle-group', 'equipment', 'exercise-variant', 'media', 'import', 'program-template', 'program-category'].includes(query.contentType)) ||
        (query.contentId !== undefined && !identifier.test(query.contentId)) ||
        (query.actorUserId !== undefined && !uuid.test(query.actorUserId))) reject(400, 'BAD_REQUEST');
    const dates = [query.from, query.to].map(value => {
      if (value === undefined) return null;
      if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/i.test(value) || !Number.isFinite(Date.parse(value))) reject(400, 'BAD_REQUEST');
      return new Date(value).toISOString();
    });
    if (dates[0] && dates[1] && dates[0] >= dates[1]) reject(400, 'BAD_REQUEST');
    const filter = fingerprint([query.contentType, query.contentId, query.actorUserId, ...dates, limit]);
    const cursor = decodeCursor(query.cursor, filter);
    if (cursor && (!/^\d{1,19}$/.test(cursor.key) || BigInt(cursor.key) > 9223372036854775807n)) reject(400, 'INVALID_CURSOR');
    const { rows } = await this.db.query<Record<string, unknown> & { sequence: string; contentId: string; at: Date }>(`
      SELECT * FROM (SELECT sequence,id,actor_id,actor_id AS "actorUserId",action,at,revision,
        CASE WHEN content_type='exercise' AND reason IN ('program_template','program_category')
          THEN replace(reason,'_','-') ELSE content_type END AS "contentType",
        content_id,content_id AS "contentId",before_version AS "beforeVersion",after_version AS "afterVersion",
        source_version AS "sourceVersion",correlation_id AS "correlationId",
        CASE WHEN content_type='exercise' AND reason IN ('program_template','program_category') THEN NULL ELSE reason END AS reason
      FROM catalog_audit) audit WHERE ($1::text IS NULL OR "contentType"=$1) AND ($2::text IS NULL OR content_id=$2)
        AND ($3::uuid IS NULL OR actor_id=$3) AND ($4::timestamptz IS NULL OR at >= $4) AND ($5::timestamptz IS NULL OR at < $5)
        AND ($6::bigint IS NULL OR sequence < $6) ORDER BY sequence DESC LIMIT $7`,
      [query.contentType ?? null, query.contentId ?? null, query.actorUserId ?? null, ...dates, cursor?.key ?? null, limit + 1]);
    const page = rows.slice(0, limit), last = page.at(-1);
    return { items: page.map(({ sequence: _sequence, actor_id: _actor, content_id: _content, at, ...row }) => ({
      ...Object.fromEntries(Object.entries(row).filter(([, value]) => value !== null)), at: iso(at),
      ...(row.contentType === 'exercise' ? { exerciseId: row.contentId } : {}),
    })), nextCursor: rows.length > limit && last ? cursorFor(filter, last.contentId, last.sequence) : null };
  }

  listExerciseAudit(input: Record<string, unknown>) {
    queryInput(input, ['exerciseId', 'limit', 'cursor']);
    const { exerciseId, ...page } = input;
    return this.listAudit({ ...page, contentType: 'exercise', ...(exerciseId === undefined ? {} : { contentId: exerciseId }) });
  }

  create(draft: Draft, actor: string, key: string) {
    return command(this.db, actor, 'create', key, draft, async db => {
      await validateReferences(db, draft, false);
      const row = await db.query("INSERT INTO exercises(id,lifecycle,created_by) VALUES($1,'DRAFT',$2) ON CONFLICT DO NOTHING RETURNING id", [draft.id, actor]);
      if (!row.rows.length) reject(409, 'EXERCISE_ID_EXISTS');
      await saveRevision(db, draft, 1, actor);
      await db.query('UPDATE exercises SET current_draft_version=1 WHERE id=$1', [draft.id]);
      await audit(db, actor, 'exercise', draft.id, 'CREATE_DRAFT', null, 1, randomUUID());
      return resultOf(await getOwner(db, draft.id));
    });
  }

  update(id: string, patch: Partial<Draft>, actor: string, expected: number) {
    return this.db.transaction(async db => {
      const row = await getOwner(db, id, true);
      requireVersion(row, expected);
      if (row.lifecycle === 'ARCHIVED') reject(409, 'EXERCISE_ARCHIVED');
      const draft = { ...draftOf(row.draft), ...patch, id }, version = expected + 1;
      await validateReferences(db, draft, false);
      await saveRevision(db, draft, version, actor);
      await db.query('UPDATE exercises SET edit_version=$2,current_draft_version=$2,updated_at=now() WHERE id=$1', [id, version]);
      await audit(db, actor, 'exercise', id, 'UPDATE_DRAFT', expected, version, randomUUID());
      return resultOf(await getOwner(db, id));
    });
  }

  publish(id: string, actor: string, expected: number, key: string) {
    return command(this.db, actor, 'publish:' + id, key, { expected }, async db => {
      // The bootstrap importer uses the same lock. Publication sequence and slug changes follow commit order.
      await db.query('SELECT pg_advisory_xact_lock(73002)');
      const row = await getOwner(db, id, true);
      requireVersion(row, expected);
      if (row.lifecycle === 'ARCHIVED' || !row.current_draft_version || row.current_draft_version === row.published_from_version) reject(409, 'NO_PUBLISHABLE_DRAFT');
      const draft = draftOf(row.draft);
      if (!draft.workoutType || !draft.focusArea || !draft.difficulty) reject(422, 'EXERCISE_CLASSIFICATION_REQUIRED');
      const pins = await validateReferences(db, draft, true, this.mediaOrigin);
      const slug = (await db.query<{ exercise_id: string }>('SELECT exercise_id FROM slug_history WHERE slug=$1', [draft.slug])).rows[0];
      if (slug && slug.exercise_id !== id) reject(409, 'SLUG_UNAVAILABLE');
      await db.query("UPDATE slug_history SET state='ALIAS' WHERE exercise_id=$1 AND state='CANONICAL' AND slug<>$2", [id, draft.slug]);
      await db.query(`INSERT INTO slug_history(slug,exercise_id,state) VALUES($1,$2,'CANONICAL')
        ON CONFLICT(slug) DO UPDATE SET state='CANONICAL'`, [draft.slug, id]);
      const version = expected + 1, correlation = randomUUID();
      const type = row.current_published_version ? 'catalog.exercise.updated.v1' : 'catalog.exercise.published.v1';
      const revision = await appendEvent(db, actor, id, type, version, correlation);
      await saveRevision(db, draft, version, actor, { revision, pins, mediaOrigin: this.mediaOrigin });
      await db.query(`UPDATE exercises SET edit_version=$2,current_published_version=$2,published_from_version=current_draft_version,
        lifecycle='PUBLISHED',updated_at=now() WHERE id=$1`, [id, version]);
      await audit(db, actor, 'exercise', id, 'PUBLISH', expected, version, correlation, revision);
      return resultOf(await getOwner(db, id));
    });
  }

  unpublish(id: string, actor: string, expected: number, key: string, reason: string) {
    return command(this.db, actor, 'unpublish:' + id, key, { expected, reason }, async db => {
      await db.query('SELECT pg_advisory_xact_lock(73002)');
      const row = await getOwner(db, id, true);
      requireVersion(row, expected);
      if (row.lifecycle === 'ARCHIVED') reject(409, 'EXERCISE_ARCHIVED');
      const version = expected + 1, correlation = randomUUID();
      const wasPublished = row.lifecycle === 'PUBLISHED';
      const revision = wasPublished ? await appendEvent(db, actor, id, 'catalog.exercise.unpublished.v1', version, correlation, 'ARCHIVED') : undefined;
      await db.query(`UPDATE exercises SET edit_version=$2,current_draft_version=coalesce(current_draft_version,current_published_version),
        current_published_version=NULL,published_from_version=NULL,lifecycle='ARCHIVED',updated_at=now() WHERE id=$1`, [id, version]);
      await audit(db, actor, 'exercise', id, wasPublished ? 'UNPUBLISH' : 'ARCHIVE', expected, version, correlation, revision, reason);
      return resultOf(await getOwner(db, id));
    });
  }

  deleteArchived(id: string, actor: string, expected: number, key: string) {
    return command(this.db, actor, 'delete:' + id, key, { expected }, async db => {
      const row = await getOwner(db, id, true);
      requireVersion(row, expected);
      if (row.lifecycle !== 'ARCHIVED') reject(409, 'EXERCISE_NOT_ARCHIVED');
      await db.query('UPDATE exercises SET deleted_at=now(),edit_version=$2,updated_at=now() WHERE id=$1', [id, expected + 1]);
      await audit(db, actor, 'exercise', id, 'DELETE', expected, expected + 1, randomUUID());
      return { id, deleted: true };
    });
  }

  restore(id: string, actor: string, expected: number, key: string, selection?: RevisionSelection) {
    return command(this.db, actor, (selection ? 'restore-revision:' : 'restore:') + id, key, { expected, selection: selection ?? null }, async db => {
      const row = await getOwner(db, id, true);
      requireVersion(row, expected);
      if (!selection && row.lifecycle !== 'ARCHIVED') reject(409, 'EXERCISE_NOT_ARCHIVED');
      const sourceVersion = selection?.version ?? row.current_draft_version ?? row.current_published_version!;
      const source = await getRevision(db, 'exercise', id, sourceVersion);
      const draft = historyDraft(source.document), version = expected + 1;
      await validateReferences(db, draft, false);
      await saveRevision(db, draft, version, actor);
      await db.query(`UPDATE exercises SET edit_version=$2,current_draft_version=$2,updated_at=now(),
        lifecycle=CASE WHEN lifecycle='ARCHIVED' THEN 'DRAFT' ELSE lifecycle END WHERE id=$1`, [id, version]);
      await audit(db, actor, 'exercise', id, selection ? 'RESTORE_REVISION' : 'RESTORE', expected, version,
        randomUUID(), undefined, selection?.reason, sourceVersion);
      return selection ? { version, detail: revisionOf(await getRevision(db, 'exercise', id, version), draft) }
        : resultOf(await getOwner(db, id));
    });
  }

  async listMediaUploads(query: Record<string, unknown>) {
    const status = typeof query.status === 'string' && ['RESERVED', 'VERIFYING', 'READY', 'REJECTED', 'EXPIRED', 'FAILED'].includes(query.status) ? query.status : null;
    const limit = Math.min(Math.max(Number(query.limit) || 50, 1), 100);
    const { rows } = await this.db.query<Record<string, unknown>>(
      `SELECT id, expected_mime AS "expectedMime", expected_bytes AS "expectedBytes", detected_mime AS "detectedMime",
              status, error_code AS "errorCode", attempts, expires_at AS "createdAt", verified_at AS "verifiedAt"
       FROM media_uploads
       WHERE ($1::text IS NULL OR status=$1 OR ($1='FAILED' AND (status='REJECTED' OR (status='EXPIRED' AND error_code IS NOT NULL))))
       ORDER BY COALESCE(verified_at, expires_at) DESC LIMIT $2`,
      [status, limit],
    );
    return { items: rows };
  }

  /** Puts a failed upload back in the verification queue. Only files still stored and not attached anywhere. */
  async retryMediaUpload(id: string) {
    const { rows } = await this.db.query(
      `UPDATE media_uploads u SET status='VERIFYING',error_code=NULL,verify_after=now(),lease_token=NULL,lease_until=NULL
       WHERE id=$1 AND purged_at IS NULL AND revoked_at IS NULL AND (status='REJECTED' OR (status='EXPIRED' AND error_code='MEDIA_VERIFIER_UNAVAILABLE'))
         AND expires_at>now()-interval '1 day' RETURNING id`, [id]);
    if (!rows.length) reject(409, 'UPLOAD_NOT_RETRYABLE');
    return { id, status: 'VERIFYING' };
  }

  /** Marks an unattached upload for the existing cleanup job, which removes the stored file. */
  async discardMediaUpload(id: string) {
    const { rows } = await this.db.query(
      `UPDATE media_uploads u SET status='EXPIRED',cleanup_after=now()
       WHERE id=$1 AND purged_at IS NULL AND status IN ('RESERVED','REJECTED','EXPIRED','READY')
         AND NOT EXISTS(SELECT 1 FROM support_revisions r WHERE r.upload_id=u.id) RETURNING id`, [id]);
    if (!rows.length) reject(409, 'UPLOAD_IN_USE');
    return { id, status: 'EXPIRED' };
  }

  async listProgramCategories() {
    const { rows } = await this.db.query<Record<string, unknown>>(
      `SELECT c.id, c.name_vi AS "nameVi", c.description_vi AS "descriptionVi",
              c.sort_order AS "sortOrder", c.is_active AS "isActive",
              c.created_at AS "createdAt", c.updated_at AS "updatedAt",
              count(ptc.template_id) FILTER (WHERE pt.deleted_at IS NULL)::int AS "programCount",
              COALESCE(array_agg(ptc.template_id) FILTER (WHERE ptc.template_id IS NOT NULL AND pt.deleted_at IS NULL), '{}') AS "templateIds"
       FROM program_categories c
       LEFT JOIN program_template_categories ptc ON ptc.category_id = c.id
       LEFT JOIN program_templates pt ON pt.id = ptc.template_id
       GROUP BY c.id
       ORDER BY c.sort_order ASC, c.id ASC`,
    );
    return { items: rows };
  }

  private async syncCategoryTemplates(db: { query: Database['query'] }, categoryId: string, rawTemplateIds: unknown) {
    if (!Array.isArray(rawTemplateIds)) return [];
    const cleanIds = [...new Set(rawTemplateIds.map(x => String(x ?? '').trim()).filter(x => /^[a-z][a-z0-9_-]{1,63}$/.test(x)))];
    await db.query('DELETE FROM program_template_categories WHERE category_id=$1', [categoryId]);
    if (cleanIds.length === 0) return [];
    const { rows } = await db.query<{ id: string }>(
      'SELECT id FROM program_templates WHERE id = ANY($1::text[]) AND deleted_at IS NULL',
      [cleanIds],
    );
    const validIds = rows.map(r => r.id);
    if (validIds.length > 0) {
      await db.query(
        'INSERT INTO program_template_categories(template_id, category_id) SELECT unnest($1::text[]), $2 ON CONFLICT DO NOTHING',
        [validIds, categoryId],
      );
    }
    return validIds;
  }

  async createProgramCategory(body: Record<string, unknown>, actor: string) {
    const id = String(body.id ?? '').trim().toLowerCase();
    const nameVi = String(body.nameVi ?? '').trim();
    if (!/^[a-z][a-z0-9_-]{1,63}$/.test(id) || !nameVi || nameVi.length > 120) reject(422, 'VALIDATION_ERROR');
    const descriptionVi = String(body.descriptionVi ?? '').trim().slice(0, 300);
    const sortOrder = Number.isInteger(Number(body.sortOrder)) ? Number(body.sortOrder) : 0;
    const isActive = body.isActive === undefined ? true : Boolean(body.isActive);
    return this.db.transaction(async db => {
      const inserted = await db.query<Record<string, unknown>>(
        `INSERT INTO program_categories(id, name_vi, description_vi, sort_order, is_active)
         VALUES($1, $2, $3, $4, $5) ON CONFLICT(id) DO NOTHING
         RETURNING id, name_vi AS "nameVi", description_vi AS "descriptionVi", sort_order AS "sortOrder",
                   is_active AS "isActive", created_at AS "createdAt", updated_at AS "updatedAt"`,
        [id, nameVi, descriptionVi, sortOrder, isActive],
      );
      if (!inserted.rows.length) reject(409, 'CATEGORY_EXISTS');
      const templateIds = await this.syncCategoryTemplates(db, id, body.templateIds);
      await audit(db, actor, 'exercise', id, 'CREATE', 0, 1, randomUUID(), undefined, 'program_category');
      return { ...inserted.rows[0], programCount: templateIds.length, templateIds };
    });
  }

  async updateProgramCategory(id: string, body: Record<string, unknown>, actor: string) {
    if (!/^[a-z][a-z0-9_-]{1,63}$/.test(id)) reject(400, 'BAD_REQUEST');
    const nameVi = body.nameVi !== undefined ? String(body.nameVi).trim() : null;
    if (nameVi !== null && (!nameVi || nameVi.length > 120)) reject(422, 'VALIDATION_ERROR');
    return this.db.transaction(async db => {
      await assertUnchanged(db, 'program_categories', id, body.expectedUpdatedAt);
      const updated = (await db.query<Record<string, unknown>>(
        `UPDATE program_categories SET
           name_vi = coalesce($2, name_vi),
           description_vi = coalesce($3, description_vi),
           sort_order = coalesce($4, sort_order),
           is_active = coalesce($5, is_active),
           updated_at = now()
         WHERE id = $1
         RETURNING id, name_vi AS "nameVi", description_vi AS "descriptionVi", sort_order AS "sortOrder",
                   is_active AS "isActive", created_at AS "createdAt", updated_at AS "updatedAt"`,
        [
          id,
          nameVi,
          body.descriptionVi !== undefined ? String(body.descriptionVi).trim().slice(0, 300) : null,
          body.sortOrder !== undefined ? Number(body.sortOrder) : null,
          body.isActive !== undefined ? Boolean(body.isActive) : null,
        ],
      )).rows[0];
      if (!updated) reject(404, 'NOT_FOUND');
      let templateIds: string[];
      if (Array.isArray(body.templateIds)) {
        templateIds = await this.syncCategoryTemplates(db, id, body.templateIds);
      } else {
        const tRes = await db.query<{ template_id: string }>(
          'SELECT template_id FROM program_template_categories WHERE category_id=$1',
          [id],
        );
        templateIds = tRes.rows.map(r => r.template_id);
      }
      await audit(db, actor, 'exercise', id, 'UPDATE', 1, 2, randomUUID(), undefined, 'program_category');
      return { ...updated, templateIds, programCount: templateIds.length };
    });
  }

  async deleteProgramCategory(id: string, actor: string) {
    if (!/^[a-z][a-z0-9_-]{1,63}$/.test(id)) reject(400, 'BAD_REQUEST');
    return this.db.transaction(async db => {
      const deleted = (await db.query<{ id: string }>('DELETE FROM program_categories WHERE id=$1 RETURNING id', [id])).rows[0];
      if (!deleted) reject(404, 'NOT_FOUND');
      await audit(db, actor, 'exercise', id, 'DELETE', 1, 2, randomUUID(), undefined, 'program_category');
      return { id, deleted: true };
    });
  }

  private async syncTemplateCategories(db: { query: Database['query'] }, templateId: string, rawCategoryIds: unknown) {
    if (!Array.isArray(rawCategoryIds)) return [];
    const cleanIds = [...new Set(rawCategoryIds.map(x => String(x ?? '').trim()).filter(x => /^[a-z][a-z0-9_-]{1,63}$/.test(x)))];
    await db.query('DELETE FROM program_template_categories WHERE template_id=$1', [templateId]);
    if (cleanIds.length === 0) return [];
    const { rows } = await db.query<{ id: string }>('SELECT id FROM program_categories WHERE id = ANY($1::text[])', [cleanIds]);
    const validIds = rows.map(r => r.id);
    if (validIds.length > 0) {
      await db.query(
        'INSERT INTO program_template_categories(template_id, category_id) SELECT $1, unnest($2::text[]) ON CONFLICT DO NOTHING',
        [templateId, validIds],
      );
    }
    return validIds;
  }

  async listProgramTemplates(includeDeleted = false) {
    const { rows } = await this.db.query<Record<string, unknown>>(
      `SELECT p.id, p.title, p.subtitle, p.level,
              p.days_per_week AS "daysPerWeek", p.duration_weeks AS "durationWeeks",
              p.focus, p.schedule, p.lifecycle, p.sort_order AS "sortOrder",
              p.recommended_tier AS "recommendedTier",
              p.cover_image_url AS "coverImageUrl",
              p.cover_media_id AS "coverMediaId",
              p.equipment_summary AS "equipmentSummary",
              p.is_featured AS "isFeatured",
              COALESCE(array_agg(ptc.category_id) FILTER (WHERE ptc.category_id IS NOT NULL), '{}') AS "categoryIds",
              p.edit_version AS "editVersion",
              p.deleted_at AS "deletedAt", p.created_at AS "createdAt", p.updated_at AS "updatedAt"
       FROM program_templates p
       LEFT JOIN program_template_categories ptc ON ptc.template_id = p.id
       ${includeDeleted ? '' : 'WHERE p.deleted_at IS NULL'}
       GROUP BY p.id
       ORDER BY p.sort_order ASC, p.id ASC`,
    );
    return { items: rows };
  }

  private async validateScheduleExercises(db: { query: Database['query'] }, rawSchedule: unknown) {
    if (!Array.isArray(rawSchedule)) return [];
    const exIds = new Set<string>();
    for (const day of rawSchedule) {
      if (!day || typeof day !== 'object') continue;
      const exList = (day as Record<string, unknown>).exercises;
      if (!Array.isArray(exList)) continue;
      for (const ex of exList) {
        if (!ex || typeof ex !== 'object') continue;
        const id = String((ex as Record<string, unknown>).exerciseId ?? '').trim();
        if (!id) reject(422, 'VALIDATION_ERROR');
        exIds.add(id);
      }
    }
    if (exIds.size > 0) {
      const ids = [...exIds];
      const { rows } = await db.query<{ id: string }>(
        "SELECT id FROM exercises WHERE id = ANY($1::text[]) AND lifecycle = 'PUBLISHED'",
        [ids],
      );
      if (rows.length !== ids.length) reject(422, 'EXERCISE_UNAVAILABLE');
    }
    return rawSchedule;
  }

  async createProgramTemplate(body: Record<string, unknown>, actor: string) {
    const id = String(body.id ?? '').trim().toLowerCase();
    const title = String(body.title ?? '').trim();
    if (!/^[a-z][a-z0-9_-]{1,63}$/.test(id) || !title || title.length > 120) reject(422, 'VALIDATION_ERROR');
    const subtitle = String(body.subtitle ?? '').trim().slice(0, 300);
    const level = String(body.level ?? 'Trung bình').trim().slice(0, 60);
    const daysPerWeek = Math.min(Math.max(Number(body.daysPerWeek) || 3, 1), 7);
    const durationWeeks = Math.min(Math.max(Number(body.durationWeeks) || 6, 1), 52);
    const focus = String(body.focus ?? 'Toàn thân').trim().slice(0, 120);
    const lifecycle = ['DRAFT', 'PUBLISHED', 'ARCHIVED'].includes(String(body.lifecycle)) ? String(body.lifecycle) : 'PUBLISHED';
    const sortOrder = Number.isInteger(Number(body.sortOrder)) ? Number(body.sortOrder) : 0;
    const rawTier = body.recommendedTier;
    const recommendedTier = typeof rawTier === 'string' && ['home_no_equip', 'full_body', 'upper_lower', 'push_pull_legs'].includes(rawTier) ? rawTier : null;
    const coverImageUrl = typeof body.coverImageUrl === 'string' && body.coverImageUrl.trim() ? body.coverImageUrl.trim().slice(0, 500) : null;
    const equipmentSummary = String(body.equipmentSummary ?? 'Phòng gym').trim().slice(0, 120) || 'Phòng gym';
    const isFeatured = Boolean(body.isFeatured);
    return this.db.transaction(async db => {
      const schedule = await this.validateScheduleExercises(db, body.schedule);
      const cover = await coverFromMedia(db, body.coverMediaId);
      if (recommendedTier) {
        await db.query('UPDATE program_templates SET recommended_tier=NULL WHERE recommended_tier=$1', [recommendedTier]);
      }
      const inserted = await db.query<Record<string, unknown>>(
        `INSERT INTO program_templates(id,title,subtitle,level,days_per_week,duration_weeks,focus,schedule,lifecycle,sort_order,recommended_tier,cover_image_url,equipment_summary,is_featured,cover_media_id)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11,$12,$13,$14,$15) ON CONFLICT(id) DO NOTHING
         RETURNING id,title,subtitle,level,days_per_week AS "daysPerWeek",duration_weeks AS "durationWeeks",
                   focus,schedule,lifecycle,sort_order AS "sortOrder",recommended_tier AS "recommendedTier",
                   cover_image_url AS "coverImageUrl",equipment_summary AS "equipmentSummary",is_featured AS "isFeatured",
                   edit_version AS "editVersion",deleted_at AS "deletedAt",created_at AS "createdAt",updated_at AS "updatedAt"`,
        [id, title, subtitle, level, daysPerWeek, durationWeeks, focus, JSON.stringify(schedule), lifecycle, sortOrder, recommendedTier, cover?.url ?? coverImageUrl, equipmentSummary, isFeatured, cover?.id ?? null],
      );
      if (!inserted.rows.length) reject(409, 'TEMPLATE_EXISTS');
      const categoryIds = await this.syncTemplateCategories(db, id, body.categoryIds);
      await audit(db, actor, 'exercise', id, 'CREATE', 0, 1, randomUUID(), undefined, 'program_template');
      return { ...inserted.rows[0], categoryIds };
    });
  }

  async updateProgramTemplate(id: string, body: Record<string, unknown>, actor: string) {
    if (!/^[a-z][a-z0-9_-]{1,63}$/.test(id)) reject(400, 'BAD_REQUEST');
    return this.db.transaction(async db => {
      const existing = (await db.query<{ edit_version: number }>('SELECT edit_version FROM program_templates WHERE id=$1 AND deleted_at IS NULL FOR UPDATE', [id])).rows[0];
      if (!existing) reject(404, 'NOT_FOUND');
      await assertUnchanged(db, 'program_templates', id, body.expectedUpdatedAt);
      const title = body.title !== undefined ? String(body.title).trim() : null;
      if (title !== null && (!title || title.length > 120)) reject(422, 'VALIDATION_ERROR');
      const lifecycle = body.lifecycle !== undefined ? String(body.lifecycle) : null;
      if (lifecycle !== null && !['DRAFT', 'PUBLISHED', 'ARCHIVED'].includes(lifecycle)) reject(422, 'VALIDATION_ERROR');
      const validatedSchedule = body.schedule !== undefined
        ? JSON.stringify(await this.validateScheduleExercises(db, body.schedule))
        : null;
      const hasTier = Object.prototype.hasOwnProperty.call(body, 'recommendedTier');
      const recommendedTier = hasTier && typeof body.recommendedTier === 'string' && ['home_no_equip', 'full_body', 'upper_lower', 'push_pull_legs'].includes(body.recommendedTier)
        ? body.recommendedTier
        : null;
      const cover = await coverFromMedia(db, body.coverMediaId);
      const hasCover = cover !== undefined || Object.prototype.hasOwnProperty.call(body, 'coverImageUrl');
      const coverImageUrl = cover ? cover.url : hasCover && typeof body.coverImageUrl === 'string' && body.coverImageUrl.trim() ? body.coverImageUrl.trim().slice(0, 500) : null;
      if (hasTier && recommendedTier) {
        await db.query('UPDATE program_templates SET recommended_tier=NULL WHERE recommended_tier=$1 AND id<>$2', [recommendedTier, id]);
      }
      const updated = (await db.query<Record<string, unknown>>(
        `UPDATE program_templates SET
           title=coalesce($2,title),
           subtitle=coalesce($3,subtitle),
           level=coalesce($4,level),
           days_per_week=coalesce($5,days_per_week),
           duration_weeks=coalesce($6,duration_weeks),
           focus=coalesce($7,focus),
           schedule=coalesce($8::jsonb,schedule),
           lifecycle=coalesce($9,lifecycle),
           sort_order=coalesce($10,sort_order),
           recommended_tier=CASE WHEN $11::boolean THEN $12 ELSE recommended_tier END,
           cover_image_url=CASE WHEN $13::boolean THEN $14 ELSE cover_image_url END,
           cover_media_id=CASE WHEN $13::boolean THEN $17 ELSE cover_media_id END,
           equipment_summary=coalesce($15,equipment_summary),
           is_featured=coalesce($16,is_featured),
           edit_version=edit_version+1,
           updated_at=now()
         WHERE id=$1
         RETURNING id,title,subtitle,level,days_per_week AS "daysPerWeek",duration_weeks AS "durationWeeks",
                   focus,schedule,lifecycle,sort_order AS "sortOrder",recommended_tier AS "recommendedTier",
                   cover_image_url AS "coverImageUrl",cover_media_id AS "coverMediaId",equipment_summary AS "equipmentSummary",is_featured AS "isFeatured",
                   edit_version AS "editVersion",deleted_at AS "deletedAt",created_at AS "createdAt",updated_at AS "updatedAt"`,
        [
          id, title,
          body.subtitle !== undefined ? String(body.subtitle).trim().slice(0, 300) : null,
          body.level !== undefined ? String(body.level).trim().slice(0, 60) : null,
          body.daysPerWeek !== undefined ? Math.min(Math.max(Number(body.daysPerWeek) || 3, 1), 7) : null,
          body.durationWeeks !== undefined ? Math.min(Math.max(Number(body.durationWeeks) || 6, 1), 52) : null,
          body.focus !== undefined ? String(body.focus).trim().slice(0, 120) : null,
          validatedSchedule,
          lifecycle,
          body.sortOrder !== undefined ? Number(body.sortOrder) : null,
          hasTier,
          recommendedTier,
          hasCover,
          coverImageUrl,
          body.equipmentSummary !== undefined ? String(body.equipmentSummary).trim().slice(0, 120) : null,
          body.isFeatured !== undefined ? Boolean(body.isFeatured) : null,
          cover?.id ?? null,
        ],
      )).rows[0];
      if (updated.lifecycle === 'PUBLISHED' && updated.coverMediaId && !(await db.query("SELECT 1 FROM media_assets WHERE id=$1 AND lifecycle='PUBLISHED'", [updated.coverMediaId])).rows.length) reject(422, 'COVER_MEDIA_NOT_PUBLISHED');
      let categoryIds: string[];
      if (Array.isArray(body.categoryIds)) {
        categoryIds = await this.syncTemplateCategories(db, id, body.categoryIds);
      } else {
        const catRes = await db.query<{ category_id: string }>('SELECT category_id FROM program_template_categories WHERE template_id=$1', [id]);
        categoryIds = catRes.rows.map(r => r.category_id);
      }
      await audit(db, actor, 'exercise', id, 'UPDATE', existing.edit_version, existing.edit_version + 1, randomUUID(), undefined, 'program_template');
      return { ...updated, categoryIds };
    });
  }

  async deleteProgramTemplate(id: string, actor: string) {
    if (!/^[a-z][a-z0-9_-]{1,63}$/.test(id)) reject(400, 'BAD_REQUEST');
    return this.db.transaction(async db => {
      const existing = (await db.query<{ edit_version: number }>('SELECT edit_version FROM program_templates WHERE id=$1 FOR UPDATE', [id])).rows[0];
      if (!existing) reject(404, 'NOT_FOUND');
      await db.query("UPDATE program_templates SET deleted_at=now(),lifecycle='ARCHIVED',edit_version=edit_version+1,updated_at=now() WHERE id=$1", [id]);
      await audit(db, actor, 'exercise', id, 'DELETE', existing.edit_version, existing.edit_version + 1, randomUUID(), undefined, 'program_template');
      return { id, deleted: true };
    });
  }

  async restoreProgramTemplate(id: string, actor: string) {
    if (!/^[a-z][a-z0-9_-]{1,63}$/.test(id)) reject(400, 'BAD_REQUEST');
    return this.db.transaction(async db => {
      const existing = (await db.query<{ edit_version: number }>('SELECT edit_version FROM program_templates WHERE id=$1 FOR UPDATE', [id])).rows[0];
      if (!existing) reject(404, 'NOT_FOUND');
      const restored = (await db.query<Record<string, unknown>>(
        `UPDATE program_templates SET deleted_at=NULL,lifecycle='PUBLISHED',edit_version=edit_version+1,updated_at=now() WHERE id=$1
         RETURNING id,title,subtitle,level,days_per_week AS "daysPerWeek",duration_weeks AS "durationWeeks",
                   focus,schedule,lifecycle,sort_order AS "sortOrder",edit_version AS "editVersion",
                   deleted_at AS "deletedAt",created_at AS "createdAt",updated_at AS "updatedAt"`,
        [id],
      )).rows[0];
      await audit(db, actor, 'exercise', id, 'RESTORE', existing.edit_version, existing.edit_version + 1, randomUUID(), undefined, 'program_template');
      return restored;
    });
  }
}
