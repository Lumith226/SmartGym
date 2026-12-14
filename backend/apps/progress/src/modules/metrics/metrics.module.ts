import { randomUUID } from 'node:crypto';
import { Body, CanActivate, Controller, Delete, Get, HttpCode, Module, Param, Post, Put, Query, Req, UseGuards, type DynamicModule, type Type } from '@nestjs/common';
import type { Database, SqlClient } from '../../database.js';
import { type ProgressRequest } from '../../auth.js';
import { reject } from '../../contract.js';

export type FitnessMetricsInput = {
  sex: 'male' | 'female';
  age: number;
  heightCm: number;
  weightKg: number;
  activityFactor: number;
  goal: 'cut' | 'maintain' | 'bulk';
  macroSplit?: { proteinPct: number; carbsPct: number; fatPct: number };
  trainingPlace?: 'home_none' | 'home_weights' | 'gym';
  notes?: string;
};

const ageFrom = (birthYear: number) => new Date().getFullYear() - birthYear;
/** Adult formulas and BMI bands do not apply under 18; an underweight person is not offered a deficit. */
const advisoryOf = (age: number, bmi: number) => age < 18 ? 'MINOR' as const : bmi < 18.5 ? 'UNDERWEIGHT' as const : null;

const GOAL_ADJUSTMENTS: Record<FitnessMetricsInput['goal'], number> = {
  cut: -400,
  maintain: 0,
  bulk: 300,
};

function validateMetricsInput(raw: unknown): FitnessMetricsInput {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) reject(422, 'VALIDATION_ERROR');
  const body = raw as Record<string, unknown>;
  const sex = body.sex;
  const age = body.birthYear === undefined ? Number(body.age) : ageFrom(Number(body.birthYear));
  const trainingPlace = body.trainingPlace;
  if (trainingPlace !== undefined && trainingPlace !== 'home_none' && trainingPlace !== 'home_weights' && trainingPlace !== 'gym') reject(422, 'VALIDATION_ERROR');
  const heightCm = Number(body.heightCm);
  const weightKg = Number(body.weightKg);
  const activityFactor = Number(body.activityFactor);
  const goal = body.goal;
  if ((sex !== 'male' && sex !== 'female') ||
      !Number.isInteger(age) || age < 12 || age > 100 ||
      !Number.isFinite(heightCm) || heightCm < 100 || heightCm > 250 ||
      !Number.isFinite(weightKg) || weightKg < 25 || weightKg > 250 ||
      !Number.isFinite(activityFactor) || activityFactor < 1.1 || activityFactor > 2.5 ||
      (goal !== 'cut' && goal !== 'maintain' && goal !== 'bulk')) {
    reject(422, 'VALIDATION_ERROR');
  }
  let macroSplit: FitnessMetricsInput['macroSplit'];
  if (body.macroSplit !== undefined) {
    if (!body.macroSplit || typeof body.macroSplit !== 'object' || Array.isArray(body.macroSplit)) reject(422, 'VALIDATION_ERROR');
    const split = body.macroSplit as Record<string, unknown>;
    const proteinPct = Number(split.proteinPct), carbsPct = Number(split.carbsPct), fatPct = Number(split.fatPct);
    if (!Number.isFinite(proteinPct) || !Number.isFinite(carbsPct) || !Number.isFinite(fatPct) ||
        proteinPct < 10 || carbsPct < 5 || fatPct < 10 || Math.round(proteinPct + carbsPct + fatPct) !== 100) {
      reject(422, 'VALIDATION_ERROR');
    }
    macroSplit = { proteinPct, carbsPct, fatPct };
  }
  const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 300) : undefined;
  return { sex, age, heightCm: Number(heightCm.toFixed(1)), weightKg: Number(weightKg.toFixed(1)), activityFactor: activityFactor, goal, macroSplit, trainingPlace: trainingPlace as FitnessMetricsInput['trainingPlace'], notes };
}

function recommendTemplate(input: FitnessMetricsInput): string {
  if (input.trainingPlace === 'home_none' || input.trainingPlace === 'home_weights') return 'home_no_equip';
  if (input.activityFactor <= 1.25) return input.trainingPlace === 'gym' ? 'full_body' : 'home_no_equip';
  if (input.activityFactor <= 1.45) return 'full_body';
  if (input.goal === 'bulk' && input.activityFactor >= 1.7) return 'push_pull_legs';
  if (input.activityFactor >= 1.55) return 'upper_lower';
  return 'full_body';
}

export function calculateFitnessMetrics(input: FitnessMetricsInput) {
  const heightM = input.heightCm / 100;
  const bmi = Number((input.weightKg / (heightM * heightM)).toFixed(1));
  const bmiCategory = bmi < 18.5 ? 'UNDERWEIGHT' : bmi < 25 ? 'NORMAL' : bmi < 30 ? 'OVERWEIGHT' : 'OBESE';
  const bmr = Math.round(10 * input.weightKg + 6.25 * input.heightCm - 5 * input.age + (input.sex === 'male' ? 5 : -161));
  const tdee = Math.round(bmr * input.activityFactor);
  const advisory = advisoryOf(input.age, bmi);
  const goal = advisory === 'MINOR' || (advisory === 'UNDERWEIGHT' && input.goal === 'cut') ? 'maintain' : input.goal;
  const targetCalories = Math.max(1200, tdee + GOAL_ADJUSTMENTS[goal]);
  const split = input.macroSplit ?? (goal === 'cut'
    ? { proteinPct: 35, carbsPct: 35, fatPct: 30 }
    : goal === 'bulk'
      ? { proteinPct: 28, carbsPct: 47, fatPct: 25 }
      : { proteinPct: 30, carbsPct: 40, fatPct: 30 });
  const waterMl = Math.round((input.weightKg * 35) / 50) * 50;
  const recommendedTemplateId = recommendTemplate({ ...input, goal });
  return {
    goal,
    advisory,
    bmi,
    bmiCategory,
    bmr,
    tdee,
    targetCalories,
    waterMl,
    recommendedTemplateId,
    macros: {
      proteinGrams: Math.round((targetCalories * (split.proteinPct / 100)) / 4),
      carbsGrams: Math.round((targetCalories * (split.carbsPct / 100)) / 4),
      fatGrams: Math.round((targetCalories * (split.fatPct / 100)) / 9),
      split,
    },
  };
}

const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;

export type WeighInInput = { weightKg: number; measuredAt?: Date; heightCm?: number; notes?: string };

/** A weigh-in: kg 25–250, optional time (not in the future, at most 5 years back), optional height when no goal is saved. */
export function validateWeighIn(raw: unknown, now = new Date()): WeighInInput {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) reject(422, 'VALIDATION_ERROR');
  const body = raw as Record<string, unknown>;
  const allowed = new Set(['weightKg', 'measuredAt', 'heightCm', 'notes']);
  if (Object.keys(body).some(key => !allowed.has(key))) reject(422, 'VALIDATION_ERROR');
  const weightKg = body.weightKg;
  if (typeof weightKg !== 'number' || !Number.isFinite(weightKg) || weightKg < 25 || weightKg > 250) reject(422, 'VALIDATION_ERROR');
  let measuredAt: Date | undefined;
  if (body.measuredAt !== undefined) {
    if (typeof body.measuredAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T/.test(body.measuredAt)) reject(422, 'VALIDATION_ERROR');
    measuredAt = new Date(body.measuredAt);
    if (!Number.isFinite(measuredAt.getTime())) reject(422, 'VALIDATION_ERROR');
    if (measuredAt.getTime() > now.getTime() + 300000) reject(422, 'MEASURED_AT_IN_FUTURE');
    if (measuredAt.getTime() < now.getTime() - 5 * 366 * 86400000) reject(422, 'VALIDATION_ERROR');
  }
  let heightCm: number | undefined;
  if (body.heightCm !== undefined) {
    if (typeof body.heightCm !== 'number' || !Number.isFinite(body.heightCm) || body.heightCm < 100 || body.heightCm > 250) reject(422, 'VALIDATION_ERROR');
    heightCm = body.heightCm;
  }
  if (body.notes !== undefined && typeof body.notes !== 'string') reject(422, 'VALIDATION_ERROR');
  const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 300) || undefined : undefined;
  return { weightKg: Number(weightKg.toFixed(1)), measuredAt, heightCm, notes };
}

const bmiOf = (weightKg: number, heightCm: number) => Number((weightKg / (heightCm / 100) ** 2).toFixed(1));

function mapMeasurement(r: Record<string, unknown>) {
  return {
    id: String(r.id),
    measuredAt: r.measured_at instanceof Date ? r.measured_at.toISOString() : String(r.measured_at),
    weightKg: Number(r.weight_kg),
    bmi: Number(r.bmi),
    notes: typeof r.notes === 'string' ? r.notes : null,
  };
}

function mapGoalRow(row: Record<string, unknown> | undefined) {
  if (!row) return null;
  return {
    sex: String(row.sex) as 'male' | 'female',
    age: row.birth_year ? ageFrom(Number(row.birth_year)) : Number(row.age),
    birthYear: row.birth_year ? Number(row.birth_year) : null,
    trainingPlace: row.training_place ? String(row.training_place) : null,
    advisory: advisoryOf(row.birth_year ? ageFrom(Number(row.birth_year)) : Number(row.age), Number(row.bmi)),
    heightCm: Number(row.height_cm),
    weightKg: Number(row.weight_kg),
    activityFactor: Number(row.activity_factor),
    goal: String(row.goal) as 'cut' | 'maintain' | 'bulk',
    bmi: Number(row.bmi),
    bmiCategory: String(row.bmi_category),
    bmr: Number(row.bmr),
    tdee: Number(row.tdee),
    targetCalories: Number(row.target_calories),
    waterMl: Number(row.water_ml),
    recommendedTemplateId: String(row.recommended_template_id ?? 'full_body'),
    macros: {
      proteinGrams: Number(row.protein_grams),
      carbsGrams: Number(row.carbs_grams),
      fatGrams: Number(row.fat_grams),
    },
    updatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at),
  };
}

export function createProgressMetricsModule(db: Database, OwnerGuard: Type<CanActivate>, AdminGuard: Type<CanActivate>): DynamicModule {
  async function loadHistory(ownerId: string, limit = 10, client: SqlClient = db) {
    const { rows } = await client.query<Record<string, unknown>>(
      `SELECT id, measured_at, weight_kg, bmi, notes
       FROM body_measurements
       WHERE owner_user_id = $1
       ORDER BY measured_at DESC, id DESC
       LIMIT $2`,
      [ownerId, limit],
    );
    return rows.map(mapMeasurement);
  }
  // One writer per owner at a time, so a goal save and a weigh-in never interleave.
  const ownerLock = (client: SqlClient, ownerId: string) => client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 30088))', [ownerId]);

  @Controller('api/v1/progress/metrics')
  @UseGuards(OwnerGuard)
  class ProgressMetricsController {
    @Post('calculate')
    @HttpCode(200)
    calculate(@Body() body: unknown) {
      return calculateFitnessMetrics(validateMetricsInput(body));
    }

    @Get('goal')
    async getGoal(@Req() req: ProgressRequest) {
      const ownerId = req.actor!;
      const [{ rows }, history] = await Promise.all([
        db.query<Record<string, unknown>>('SELECT * FROM body_goals WHERE owner_user_id = $1', [ownerId]),
        loadHistory(ownerId),
      ]);
      return { goal: mapGoalRow(rows[0]), history };
    }

    @Put('goal')
    @HttpCode(200)
    async saveGoal(@Req() req: ProgressRequest, @Body() body: unknown) {
      const ownerId = req.actor!;
      const input = validateMetricsInput(body);
      return db.transaction(async client => {
      await ownerLock(client, ownerId);
      // A save without the place (the Tools page) keeps the one already chosen.
      const kept = (await client.query<{ training_place: FitnessMetricsInput['trainingPlace'] | null }>('SELECT training_place FROM body_goals WHERE owner_user_id = $1', [ownerId])).rows[0];
      const calc = calculateFitnessMetrics({ ...input, trainingPlace: input.trainingPlace ?? kept?.training_place ?? undefined });
      const { rows } = await client.query<Record<string, unknown>>(
        `INSERT INTO body_goals (
           owner_user_id, sex, age, height_cm, weight_kg, activity_factor, goal,
           bmi, bmi_category, bmr, tdee, target_calories, protein_grams, carbs_grams, fat_grams,
           water_ml, recommended_template_id, birth_year, training_place, updated_at
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,now())
         ON CONFLICT (owner_user_id) DO UPDATE SET
           sex=EXCLUDED.sex, age=EXCLUDED.age, height_cm=EXCLUDED.height_cm, weight_kg=EXCLUDED.weight_kg,
           activity_factor=EXCLUDED.activity_factor, goal=EXCLUDED.goal, bmi=EXCLUDED.bmi,
           bmi_category=EXCLUDED.bmi_category, bmr=EXCLUDED.bmr, tdee=EXCLUDED.tdee,
           target_calories=EXCLUDED.target_calories, protein_grams=EXCLUDED.protein_grams,
           carbs_grams=EXCLUDED.carbs_grams, fat_grams=EXCLUDED.fat_grams, water_ml=EXCLUDED.water_ml,
           recommended_template_id=EXCLUDED.recommended_template_id, birth_year=EXCLUDED.birth_year,
           training_place=coalesce(EXCLUDED.training_place, body_goals.training_place), updated_at=now()
         RETURNING *`,
        [
          ownerId, input.sex, input.age, input.heightCm, input.weightKg, input.activityFactor, calc.goal,
          calc.bmi, calc.bmiCategory, calc.bmr, calc.tdee, calc.targetCalories,
          calc.macros.proteinGrams, calc.macros.carbsGrams, calc.macros.fatGrams,
          calc.waterMl, calc.recommendedTemplateId, new Date().getFullYear() - input.age, input.trainingPlace ?? null,
        ],
      );
      // Saving the profile is a weigh-in only when the weight differs from the last one.
      const latest = (await client.query<{ weight_kg: string }>(
        `SELECT weight_kg FROM body_measurements
         WHERE owner_user_id = $1 ORDER BY measured_at DESC, id DESC LIMIT 1`, [ownerId])).rows[0];
      if (!latest || Number(latest.weight_kg) !== input.weightKg) {
        await client.query(
          `INSERT INTO body_measurements (id, owner_user_id, measured_at, weight_kg, bmi, notes, height_cm)
           VALUES ($1, $2, now(), $3, $4, $5, $6)`,
          [randomUUID(), ownerId, input.weightKg, calc.bmi, input.notes ?? null, input.heightCm],
        );
      }
      return { goal: mapGoalRow(rows[0]), history: await loadHistory(ownerId, 10, client) };
      });
    }

    /** Weigh-ins, newest first (T88). */
    @Get('measurements')
    async measurements(@Req() req: ProgressRequest, @Query('limit') rawLimit?: string) {
      const limit = rawLimit === undefined ? 90 : Number(rawLimit);
      if (!Number.isInteger(limit) || limit < 1 || limit > 365) reject(422, 'VALIDATION_ERROR');
      return { items: await loadHistory(req.actor!, limit) };
    }

    @Post('measurements')
    @HttpCode(201)
    async addMeasurement(@Req() req: ProgressRequest, @Body() body: unknown) {
      const ownerId = req.actor!, input = validateWeighIn(body);
      return db.transaction(async client => {
        await ownerLock(client, ownerId);
        // Height: given now, else the saved goal, else the one used for the latest weigh-in that had it.
        const known = (await client.query<{ height_cm: string }>(
          `SELECT height_cm, 0 AS rank FROM body_goals WHERE owner_user_id = $1
           UNION ALL (SELECT height_cm, 1 FROM body_measurements WHERE owner_user_id = $1 AND height_cm IS NOT NULL ORDER BY measured_at DESC, id DESC LIMIT 1)
           ORDER BY rank LIMIT 1`, [ownerId])).rows[0];
        const heightCm = input.heightCm ?? (known ? Number(known.height_cm) : undefined);
        if (!heightCm) reject(422, 'HEIGHT_REQUIRED');
        const { rows } = await client.query<Record<string, unknown>>(
          `INSERT INTO body_measurements (id, owner_user_id, measured_at, weight_kg, bmi, notes, height_cm)
           VALUES ($1, $2, coalesce($3::timestamptz, now()), $4, $5, $6, $7) RETURNING *`,
          [randomUUID(), ownerId, input.measuredAt?.toISOString() ?? null, input.weightKg, bmiOf(input.weightKg, heightCm!), input.notes ?? null, heightCm],
        );
        // The newest weigh-in also updates the saved goal, so Tools, Overview and Chat show one current weight.
        const newest = (await client.query<{ id: string }>(
          'SELECT id FROM body_measurements WHERE owner_user_id = $1 ORDER BY measured_at DESC, id DESC LIMIT 1', [ownerId])).rows[0];
        const saved = (await client.query<Record<string, unknown>>('SELECT * FROM body_goals WHERE owner_user_id = $1', [ownerId])).rows[0];
        if (saved && newest?.id === rows[0].id) {
          const calc = calculateFitnessMetrics({
            sex: saved.sex, age: saved.birth_year ? ageFrom(Number(saved.birth_year)) : Number(saved.age), trainingPlace: saved.training_place ?? undefined, heightCm: heightCm!, weightKg: input.weightKg,
            activityFactor: Number(saved.activity_factor), goal: saved.goal,
          } as Parameters<typeof calculateFitnessMetrics>[0]);
          await client.query(
            `UPDATE body_goals SET height_cm=$2, weight_kg=$3, bmi=$4, bmi_category=$5, bmr=$6, tdee=$7, target_calories=$8,
               protein_grams=$9, carbs_grams=$10, fat_grams=$11, water_ml=$12, recommended_template_id=$13, updated_at=now()
             WHERE owner_user_id=$1`,
            [ownerId, heightCm, input.weightKg, calc.bmi, calc.bmiCategory, calc.bmr, calc.tdee, calc.targetCalories,
              calc.macros.proteinGrams, calc.macros.carbsGrams, calc.macros.fatGrams, calc.waterMl, calc.recommendedTemplateId],
          );
        }
        return mapMeasurement(rows[0]);
      });
    }

    @Delete('measurements/:id')
    @HttpCode(204)
    async deleteMeasurement(@Req() req: ProgressRequest, @Param('id') id: string) {
      if (!UUID.test(id)) reject(404, 'NOT_FOUND');
      const { rows } = await db.query('DELETE FROM body_measurements WHERE id = $1 AND owner_user_id = $2 RETURNING id', [id, req.actor!]);
      if (!rows.length) reject(404, 'NOT_FOUND');
    }
  }

  @Controller('api/v1/admin/progress')
  @UseGuards(AdminGuard)
  class ProgressAdminController {
    @Get('stats')
    async stats() {
      const row = (await db.query<Record<string, string>>(`
        SELECT
          count(*) FILTER (WHERE deleted_at IS NULL)::text AS total_logs,
          count(*) FILTER (WHERE deleted_at IS NULL AND source_type IN ('POSE','AI'))::text AS pose_logs,
          count(*) FILTER (WHERE deleted_at IS NULL AND source_type='OCCURRENCE')::text AS scheduled_logs,
          count(*) FILTER (WHERE deleted_at IS NULL AND source_type='MANUAL')::text AS manual_logs,
          count(DISTINCT owner_user_id) FILTER (WHERE deleted_at IS NULL)::text AS active_users,
          count(*) FILTER (WHERE deleted_at IS NULL AND performed_at >= now() - interval '7 days')::text AS logs_7d,
          count(*) FILTER (WHERE deleted_at IS NULL AND performed_at >= now() - interval '30 days')::text AS logs_30d
        FROM workout_logs
      `)).rows[0];
      const daily = (await db.query<{ date: string; count: number }>(`
        SELECT to_char((performed_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, 'YYYY-MM-DD') AS date, count(*)::int AS count
        FROM workout_logs WHERE deleted_at IS NULL AND performed_at >= now() - interval '366 days' GROUP BY 1 ORDER BY 1`)).rows;
      return {
        totalLogs: Number(row?.total_logs ?? 0),
        poseLogs: Number(row?.pose_logs ?? 0),
        scheduledLogs: Number(row?.scheduled_logs ?? 0),
        manualLogs: Number(row?.manual_logs ?? 0),
        activeUsers: Number(row?.active_users ?? 0),
        logsLast7Days: Number(row?.logs_7d ?? 0),
        logsLast30Days: Number(row?.logs_30d ?? 0),
        daily,
      };
    }
  }

  @Module({ controllers: [ProgressMetricsController, ProgressAdminController] })
  class ProgressMetricsAndAdminModule {}

  return { module: ProgressMetricsAndAdminModule };
}
