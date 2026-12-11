import { HttpException, Inject, Injectable } from '@nestjs/common';
import type { Database } from '../../database.js';
import { createHash } from 'node:crypto';
import type { Exercise } from '../../import.js';
import { listPoseLinks } from './pose-exercise-links.js';
import { cachedExercise } from '../../public-cache.js';

function invalid(message: string): never {
  throw new HttpException(message, 400);
}

type LibraryCard = Awaited<ReturnType<ExerciseLibraryService['list']>>['items'][number];

@Injectable()
export class ExerciseLibraryService {
  constructor(@Inject('DATABASE') private readonly database: Database) {}

  poseLinks() { return listPoseLinks(this.database, true); }

  async groups() {
    const result = await this.database.query(
      "SELECT id,label_vi AS \"labelVi\",slug,svg_regions AS \"svgRegions\" FROM muscle_groups WHERE lifecycle='PUBLISHED' ORDER BY sort_order,id",
    );
    return { items: result.rows };
  }

  async equipment() {
    const result = await this.database.query(
      "SELECT id,label_vi AS \"labelVi\",slug FROM equipment WHERE lifecycle='PUBLISHED' ORDER BY id",
    );
    return { items: result.rows };
  }

  async programCategories() {
    const result = await this.database.query(
      `SELECT id, name_vi AS "nameVi", description_vi AS "descriptionVi", sort_order AS "sortOrder", is_active AS "isActive"
       FROM program_categories
       WHERE is_active = true
       ORDER BY sort_order ASC, id ASC`,
    );
    return { items: result.rows };
  }

  async programTemplates() {
    const result = await this.database.query(
      `SELECT p.id, p.title, p.subtitle, p.level,
              p.days_per_week AS "daysPerWeek", p.duration_weeks AS "durationWeeks",
              p.focus, p.schedule, p.sort_order AS "sortOrder",
              p.recommended_tier AS "recommendedTier",
              p.cover_image_url AS "coverImageUrl",
              p.equipment_summary AS "equipmentSummary",
              p.is_featured AS "isFeatured",
              COALESCE(array_agg(ptc.category_id) FILTER (WHERE ptc.category_id IS NOT NULL), '{}') AS "categoryIds"
       FROM program_templates p
       LEFT JOIN program_template_categories ptc ON ptc.template_id = p.id
       WHERE p.lifecycle = 'PUBLISHED' AND p.deleted_at IS NULL
       GROUP BY p.id
       ORDER BY p.sort_order ASC, p.id ASC`,
    );
    return { items: result.rows };
  }

  /**
   * Facet counts. Without filters they cover the whole library; with filters each dimension is
   * counted over the exercises matching every *other* active filter, so "Ngực 5" means picking
   * Ngực next really yields 5 results.
   */
  async facets(query: Record<string, unknown> = {}) {
    const active = ['q', 'muscleGroupId', 'equipmentId', 'workoutType', 'focusArea', 'difficulty', 'workoutTypes', 'equipmentIds', 'difficulties', 'place', 'exerciseIds']
      .filter(key => query[key] !== undefined && query[key] !== '');
    if (active.length) return this.filteredFacets(Object.fromEntries(active.map(key => [key, query[key]])));
    return this.globalFacets();
  }

  private async matchingCards(query: Record<string, unknown>) {
    const cards: LibraryCard[] = [];
    for (let page = 1; page <= 50; page++) {
      const result = await this.list({ ...query, limit: '100', page: String(page) });
      cards.push(...result.items);
      if (page >= result.totalPages) break;
    }
    return cards;
  }

  private async filteredFacets(query: Record<string, unknown>) {
    const without = (...keys: string[]) => Object.fromEntries(Object.entries(query).filter(([key]) => !keys.includes(key)));
    const tally = (cards: LibraryCard[], pick: (card: LibraryCard) => unknown[]) => {
      const counts: Record<string, number> = {};
      for (const card of cards) for (const key of new Set(pick(card).filter(value => value !== undefined && value !== null).map(String))) counts[key] = (counts[key] ?? 0) + 1;
      return counts;
    };
    const [all, byMuscle, byType, byDifficulty, byEquipment, byFocus] = await Promise.all([
      this.matchingCards(query),
      this.matchingCards(without('muscleGroupId')),
      this.matchingCards(without('workoutType', 'workoutTypes')),
      this.matchingCards(without('difficulty', 'difficulties')),
      this.matchingCards(without('equipmentId', 'equipmentIds')),
      this.matchingCards(without('focusArea')),
    ]);
    return {
      total: all.length,
      workoutTypes: tally(byType, card => [card.workoutType]),
      focusAreas: tally(byFocus, card => [card.focusArea]),
      difficulties: tally(byDifficulty, card => [card.difficulty]),
      equipment: tally(byEquipment, card => card.equipmentIds ?? []),
      muscleGroups: tally(byMuscle, card => [...(card.primaryMuscleIds ?? []), ...(card.secondaryMuscleIds ?? [])]),
      muscleGroupsTotal: byMuscle.length,
    };
  }

  private async globalFacets() {
    const totalRes = await this.database.query<{ count: string }>(
      "SELECT count(*)::text AS count FROM exercises WHERE lifecycle='PUBLISHED'",
    );
    const typeRes = await this.database.query<{ key: string; count: string }>(
      `SELECT r.document->>'workoutType' AS key, count(*)::text AS count
       FROM exercises e JOIN exercise_revisions r ON r.exercise_id=e.id AND r.version=e.current_published_version
       WHERE e.lifecycle='PUBLISHED' AND r.document->>'workoutType' IS NOT NULL GROUP BY 1`,
    );
    const focusRes = await this.database.query<{ key: string; count: string }>(
      `SELECT r.document->>'focusArea' AS key, count(*)::text AS count
       FROM exercises e JOIN exercise_revisions r ON r.exercise_id=e.id AND r.version=e.current_published_version
       WHERE e.lifecycle='PUBLISHED' AND r.document->>'focusArea' IS NOT NULL GROUP BY 1`,
    );
    const diffRes = await this.database.query<{ key: string; count: string }>(
      `SELECT r.document->>'difficulty' AS key, count(*)::text AS count
       FROM exercises e JOIN exercise_revisions r ON r.exercise_id=e.id AND r.version=e.current_published_version
       WHERE e.lifecycle='PUBLISHED' AND r.document->>'difficulty' IS NOT NULL GROUP BY 1`,
    );
    const equipRes = await this.database.query<{ key: string; count: string }>(
      `SELECT g.equipment_id AS key, count(*)::text AS count
       FROM exercises e JOIN revision_equipment g ON g.exercise_id=e.id AND g.version=e.current_published_version
       WHERE e.lifecycle='PUBLISHED' GROUP BY 1`,
    );
    const muscleRes = await this.database.query<{ key: string; count: string }>(
      `SELECT g.group_id AS key, count(*)::text AS count
       FROM exercises e JOIN revision_muscle_groups g ON g.exercise_id=e.id AND g.version=e.current_published_version
       WHERE e.lifecycle='PUBLISHED' GROUP BY 1`,
    );
    const toMap = (rows: { key: string; count: string }[]) =>
      Object.fromEntries(rows.map(r => [r.key, Number(r.count)]));
    return {
      total: Number(totalRes.rows[0]?.count ?? 0),
      workoutTypes: toMap(typeRes.rows),
      focusAreas: toMap(focusRes.rows),
      difficulties: toMap(diffRes.rows),
      equipment: toMap(equipRes.rows),
      muscleGroups: toMap(muscleRes.rows),
    };
  }

  async list(query: Record<string, unknown>) {
    for (const key of Object.keys(query)) {
      if (!['q', 'muscleGroupId', 'equipmentId', 'workoutType', 'focusArea', 'difficulty', 'limit', 'cursor', 'page', 'workoutTypes', 'equipmentIds', 'difficulties', 'sort', 'place', 'exerciseIds'].includes(key) || typeof query[key] !== 'string') {
        invalid('Tham số truy vấn không hợp lệ');
      }
    }
    const q = query.q === undefined ? '' : String(query.q).trim();
    if ((query.q !== undefined && !q) || q.length > 100) invalid('Từ khóa không hợp lệ');
    // T77: every word as a prefix ("đẩy ng" → "day:* & ng:*"), folded like catalog_search_key.
    const words = q.normalize('NFD').replace(/\p{Mn}/gu, '').replace(/[Đđ]/g, 'd').toLowerCase()
      .split(/[^a-z0-9]+/).filter(Boolean).slice(0, 8);
    const prefixQuery = words.map(word => word + ':*').join(' & ');
    const limitText = String(query.limit ?? '20');
    if (!/^[1-9][0-9]*$/.test(limitText) || Number(limitText) > 100) invalid('limit phải từ 1 đến 100');
    const limit = Number(limitText);
    const pageText = String(query.page ?? '1');
    if (!/^[1-9][0-9]{0,3}$/.test(pageText)) invalid('page không hợp lệ');
    const pageNumber = Number(pageText);
    for (const key of ['muscleGroupId', 'equipmentId']) {
      if (query[key] !== undefined && !/^[a-z][a-z0-9_]{0,79}$/.test(String(query[key]))) invalid('ID bộ lọc không hợp lệ');
    }
    if (query.workoutType !== undefined && !['STRENGTH', 'CARDIO', 'HIIT', 'CORE', 'STRETCHING'].includes(String(query.workoutType))) {
      invalid('Loại bài tập không hợp lệ');
    }
    if (query.focusArea !== undefined && !['FULL_BODY', 'UPPER_BODY', 'LOWER_BODY', 'ABS'].includes(String(query.focusArea))) {
      invalid('Trọng tâm cơ thể không hợp lệ');
    }
    if (query.difficulty !== undefined && !['1', '2', '3', '4', '5'].includes(String(query.difficulty))) {
      invalid('Độ khó không hợp lệ');
    }
    const selected = (name: string, pattern: RegExp) => {
      if (query[name] === undefined) return null;
      const values = String(query[name]).split(',');
      if (values.length > 20 || !values.every(value => pattern.test(value))) invalid('Bộ lọc không hợp lệ');
      return values;
    };
    const types = selected('workoutTypes', /^(STRENGTH|CARDIO|HIIT|CORE|STRETCHING)$/);
    const equipment = selected('equipmentIds', /^[a-z][a-z0-9_]{0,79}$/);
    const difficulties = selected('difficulties', /^[1-5]$/)?.map(Number) ?? null;
    // Where the exercise can be done, decided by everything it needs rather than by any one item.
    const place = query.place === undefined ? null : String(query.place);
    if (place !== null && !['HOME_BODYWEIGHT', 'HOME_EQUIPMENT', 'GYM'].includes(place)) invalid('Nơi tập không hợp lệ');
    const only = query.exerciseIds === undefined ? null : String(query.exerciseIds).split(',');
    if (only && (only.length > 100 || !only.every(value => /^[a-z][a-z0-9_]{0,79}$/.test(value)))) invalid('Bộ lọc không hợp lệ');
    const orders: Record<string, string> = {
      default: 'id COLLATE "C"',
      name: 'catalog_search_key(document->>\'nameVi\') COLLATE "C", id COLLATE "C"',
      'diff-asc': 'coalesce((document->>\'difficulty\')::int, 1) ASC, id COLLATE "C"',
      'diff-desc': 'coalesce((document->>\'difficulty\')::int, 1) DESC, id COLLATE "C"',
    };
    const sort = String(query.sort ?? 'default');
    if (!Object.hasOwn(orders, sort) || (sort !== 'default' && query.cursor !== undefined)) invalid('Sắp xếp không hợp lệ');
    // With a keyword and the default sort, best matches (name hits, then other fields, then typos) come first.
    // Keyset cursors still walk by id, so relevance only applies to page-based browsing.
    const order = sort === 'default' && q && query.cursor === undefined ? 'rank, ' + orders.default : orders[sort];
    const filters = [
      q,
      query.muscleGroupId ?? '',
      query.equipmentId ?? '',
      query.workoutType ?? '',
      query.focusArea ?? '',
      query.difficulty ?? '',
      limit,
    ];
    const fingerprint = createHash('sha256').update(JSON.stringify(
      place || only ? [...filters, types, equipment, difficulties, place, only]
        : types || equipment || difficulties ? [...filters, types, equipment, difficulties] : filters,
    )).digest('hex');
    let after = '';
    let expectedRevision: string | undefined;
    if (query.cursor !== undefined) {
      try {
        const raw = String(query.cursor);
        if (raw.length > 1024 || !/^[A-Za-z0-9_-]+$/.test(raw)) invalid('Cursor không hợp lệ');
        const cursor = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
        if (cursor.filter !== fingerprint || typeof cursor.revision !== 'string' ||
          typeof cursor.after !== 'string' || !/^[a-z][a-z0-9_]{0,79}$/.test(cursor.after)) invalid('Cursor không còn khớp bộ lọc hoặc revision');
        after = cursor.after;
        expectedRevision = cursor.revision;
      } catch { invalid('Cursor không hợp lệ, hãy tải lại trang đầu'); }
    }
    const offset = query.cursor !== undefined ? 0 : (pageNumber - 1) * limit;
    // Count and page share a single snapshot and the same filter predicates.
    const result = await this.database.query<{ revision: string; total: string; documents: Exercise[] }>(
      `WITH filtered AS (
        SELECT e.id, r.document, r.search_key, r.search_document FROM exercises e
          JOIN exercise_revisions r ON r.exercise_id=e.id AND r.version=e.current_published_version
          WHERE e.lifecycle='PUBLISHED'
            AND ($1::text IS NULL OR EXISTS(SELECT 1 FROM revision_muscle_groups g WHERE g.exercise_id=e.id AND g.version=r.version AND g.group_id=$1))
            AND ($2::text IS NULL OR EXISTS(SELECT 1 FROM revision_equipment g WHERE g.exercise_id=e.id AND g.version=r.version AND g.equipment_id=$2))
            AND ($6::text IS NULL OR r.document->>'workoutType' = $6)
            AND ($7::text IS NULL OR r.document->>'focusArea' = $7)
            AND ($8::int IS NULL OR (r.document->>'difficulty')::int = $8)
            AND ($10::text[] IS NULL OR r.document->>'workoutType' = ANY($10))
            AND ($11::text[] IS NULL OR EXISTS(SELECT 1 FROM revision_equipment g
              WHERE g.exercise_id=e.id AND g.version=r.version AND g.equipment_id = ANY($11)))
            AND ($12::int[] IS NULL OR (r.document->>'difficulty')::int = ANY($12))
            AND ($14::text IS NULL OR $14 = (SELECT CASE
                WHEN coalesce(bool_or(g.equipment_id = ANY(ARRAY['barbell','rack','cable','machine'])), false) THEN 'GYM'
                WHEN coalesce(bool_or(g.equipment_id <> 'bodyweight'), false) THEN 'HOME_EQUIPMENT'
                ELSE 'HOME_BODYWEIGHT' END
              FROM revision_equipment g WHERE g.exercise_id=e.id AND g.version=r.version))
            AND ($15::text[] IS NULL OR e.id = ANY($15))
        ), strict AS (
          SELECT id, document,
            CASE WHEN strpos(catalog_search_key(coalesce(document->>'nameVi','') || ' ' || coalesce(document->>'nameEn','')), catalog_search_key($3)) > 0 THEN 0
                 WHEN $13::text <> '' AND to_tsvector('simple'::regconfig, catalog_search_key(coalesce(document->>'nameVi','') || ' ' || coalesce(document->>'nameEn','')))
                   @@ to_tsquery('simple'::regconfig,$13) THEN 1 ELSE 2 END::float AS rank
          FROM filtered
          WHERE strpos(search_key,catalog_search_key($3))>0
            OR ($13::text <> '' AND search_document @@ to_tsquery('simple'::regconfig,$13))
        ), fuzzy_scored AS (
          -- Typo fallback ("plnak" → Plank): only for a single word with no strict hit.
          SELECT id, document, word_similarity(catalog_search_key($3),
              catalog_search_key(coalesce(document->>'nameVi','') || ' ' || coalesce(document->>'nameEn',''))) AS score
          FROM filtered
          WHERE length($3) >= 4 AND position(' ' IN $3) = 0 AND NOT EXISTS (SELECT 1 FROM strict)
        ), fuzzy AS (
          -- Keep only names about as close as the best one, so a weak partial match does not tag along.
          SELECT id, document, (4 - score)::float AS rank FROM fuzzy_scored
          WHERE score >= 0.3 AND score >= (SELECT max(score) FROM fuzzy_scored) - 0.05
            -- Trigrams alone tie "plnak" with "Plyo"; also require one word of the name to hold most typed letters.
            AND EXISTS (SELECT 1 FROM regexp_split_to_table(catalog_search_key(coalesce(document->>'nameVi','') || ' ' || coalesce(document->>'nameEn','')), ' ') AS w(word)
              WHERE (SELECT count(*) FROM regexp_split_to_table(catalog_search_key($3), '') AS c(ch) WHERE strpos(w.word, c.ch) > 0)
                >= 0.8 * length(catalog_search_key($3)))
        ), matching AS (SELECT * FROM strict UNION ALL SELECT * FROM fuzzy
        )
        SELECT coalesce((SELECT revision FROM publication_revisions ORDER BY aggregate_version DESC LIMIT 1), 'empty') AS revision,
        (SELECT count(*)::text FROM matching) AS total,
        coalesce((SELECT jsonb_agg(page.document ORDER BY ${order}) FROM (
          SELECT id, document, rank FROM matching WHERE id COLLATE "C" > $4 COLLATE "C"
          ORDER BY ${order} OFFSET $9 LIMIT $5
        ) page), '[]'::jsonb) AS documents`,
      [
        query.muscleGroupId ?? null,
        query.equipmentId ?? null,
        q,
        after,
        limit + 1,
        query.workoutType ?? null,
        query.focusArea ?? null,
        query.difficulty ? Number(query.difficulty) : null,
        offset,
        types,
        equipment,
        difficulties,
        prefixQuery,
        place,
        only,
      ],
    );
    const { revision, total: totalText, documents: rows } = result.rows[0];
    if (expectedRevision !== undefined && revision !== expectedRevision) invalid('Cursor không còn khớp revision');
    const page = rows.slice(0, limit);
    const totalCount = Number(totalText ?? 0);
    const totalPages = Math.max(1, Math.ceil(totalCount / limit));
    return {
      items: page.map(({ id, slug, nameVi, nameEn, summary, primaryMuscleIds, secondaryMuscleIds, equipmentIds, instructions, workoutType, focusArea, difficulty, levelSets, restSeconds, poseStyle, media }) => {
        const cover = media.find(item => item && typeof item === 'object' && 'kind' in item && item.kind === 'IMAGE') ?? media[0];
        return {
          id, slug, nameVi, nameEn, summary, primaryMuscleIds, secondaryMuscleIds, equipmentIds,
          instructions: (instructions ?? []).slice(0, 6), workoutType, focusArea, difficulty, levelSets, restSeconds, poseStyle,
          media: cover ? [cover] : [],
        };
      }),
      page: pageNumber,
      pageSize: limit,
      totalCount,
      totalPages,
      nextCursor: sort === 'default' && rows.length > limit
        ? Buffer.from(JSON.stringify({ after: page.at(-1)!.id, filter: fingerprint, revision })).toString('base64url')
        : null,
    };
  }

  async detail(slug: string) {
    if (slug.length > 100 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) invalid('Slug không hợp lệ');
    const result = await this.database.query<{ state: string; id: string; version: number }>(
      `SELECT h.state,e.id,e.current_published_version AS version FROM slug_history h JOIN exercises e ON e.id=h.exercise_id
        WHERE h.slug=$1 AND e.lifecycle='PUBLISHED'`, [slug],
    );
    const row = result.rows[0];
    if (!row) throw new HttpException('Không tìm thấy bài tập', 404);
    const document = await cachedExercise(row.id, row.version, async () =>
      (await this.database.query<{ document: Exercise }>(
        'SELECT document FROM exercise_revisions WHERE exercise_id=$1 AND version=$2', [row.id, row.version],
      )).rows[0]?.document);
    if (!document) throw new HttpException('Không tìm thấy bài tập', 404);
    return { document, redirected: row.state === 'ALIAS' };
  }
}
