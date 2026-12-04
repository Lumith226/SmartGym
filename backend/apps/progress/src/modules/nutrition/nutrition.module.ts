import { randomUUID } from 'node:crypto';
import { Body, CanActivate, Controller, Delete, Get, HttpCode, Module, Param, Post, Query, Req, UseGuards, type DynamicModule, type Type } from '@nestjs/common';
import type { Database } from '../../database.js';
import type { ProgressRequest } from '../../auth.js';
import { reject } from '../../contract.js';

const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_PER_DAY = 100;

export type NutritionInput = { date: string; name: string; calories: number; proteinG: number; carbsG: number; fatG: number };

function validDate(value: unknown): string {
  if (typeof value !== 'string' || !DATE.test(value)) reject(422, 'VALIDATION_ERROR');
  const parsed = new Date(value + 'T00:00:00Z');
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) reject(422, 'VALIDATION_ERROR');
  return value;
}

/** One food of a local day: name 1–120 chars, kcal 0–5000, each macro 0–500 g. */
export function validateNutrition(raw: unknown): NutritionInput {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) reject(422, 'VALIDATION_ERROR');
  const body = raw as Record<string, unknown>;
  const allowed = new Set(['date', 'name', 'calories', 'proteinG', 'carbsG', 'fatG']);
  if (Object.keys(body).some(key => !allowed.has(key))) reject(422, 'VALIDATION_ERROR');
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name || name.length > 120) reject(422, 'VALIDATION_ERROR');
  const amount = (value: unknown, max: number, fallback?: number) => {
    if (value === undefined && fallback !== undefined) return fallback;
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > max) reject(422, 'VALIDATION_ERROR');
    return Math.round(value * 10) / 10;
  };
  return { date: validDate(body.date), name, calories: amount(body.calories, 5000), proteinG: amount(body.proteinG, 500, 0), carbsG: amount(body.carbsG, 500, 0), fatG: amount(body.fatG, 500, 0) };
}

const map = (r: Record<string, unknown>) => ({
  id: String(r.id),
  date: String(r.day),
  name: String(r.name),
  calories: Number(r.calories),
  proteinG: Number(r.protein_g),
  carbsG: Number(r.carbs_g),
  fatG: Number(r.fat_g),
  createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
});

export function createProgressNutritionModule(db: Database, OwnerGuard: Type<CanActivate>): DynamicModule {
  @Controller('api/v1/progress/nutrition')
  @UseGuards(OwnerGuard)
  class ProgressNutritionController {
    /** Foods of one local day (`date`), or of a range up to 31 days (`from`..`to`) with per-day totals. */
    @Get('entries')
    async entries(@Req() req: ProgressRequest, @Query('date') date?: string, @Query('from') from?: string, @Query('to') to?: string) {
      const start = validDate(date ?? from), end = validDate(date ?? to);
      const days = (Date.parse(end) - Date.parse(start)) / 86400000;
      if (days < 0 || days > 30) reject(422, 'VALIDATION_ERROR');
      const { rows } = await db.query<Record<string, unknown>>(
        `SELECT *, local_date::text AS day FROM nutrition_entries WHERE owner_user_id = $1 AND local_date BETWEEN $2::date AND $3::date
         ORDER BY local_date, created_at, id LIMIT 3200`, [req.actor!, start, end]);
      const items = rows.map(map);
      const totals = new Map<string, { date: string; calories: number; proteinG: number; carbsG: number; fatG: number; count: number }>();
      for (const item of items) {
        const t = totals.get(item.date) ?? { date: item.date, calories: 0, proteinG: 0, carbsG: 0, fatG: 0, count: 0 };
        t.calories += item.calories; t.proteinG += item.proteinG; t.carbsG += item.carbsG; t.fatG += item.fatG; t.count++;
        totals.set(item.date, t);
      }
      const round = (n: number) => Math.round(n * 10) / 10;
      return { from: start, to: end, items, days: [...totals.values()].map(t => ({ ...t, calories: round(t.calories), proteinG: round(t.proteinG), carbsG: round(t.carbsG), fatG: round(t.fatG) })) };
    }

    @Post('entries')
    @HttpCode(201)
    async add(@Req() req: ProgressRequest, @Body() body: unknown) {
      const owner = req.actor!, input = validateNutrition(body);
      return db.transaction(async client => {
        await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 30089))', [owner]);
        const count = Number((await client.query<{ n: string }>('SELECT count(*) AS n FROM nutrition_entries WHERE owner_user_id = $1 AND local_date = $2', [owner, input.date])).rows[0].n);
        if (count >= MAX_PER_DAY) reject(409, 'NUTRITION_DAY_FULL');
        const { rows } = await client.query<Record<string, unknown>>(
          `INSERT INTO nutrition_entries (id, owner_user_id, local_date, name, calories, protein_g, carbs_g, fat_g)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *, local_date::text AS day`,
          [randomUUID(), owner, input.date, input.name, input.calories, input.proteinG, input.carbsG, input.fatG]);
        return map(rows[0]);
      });
    }

    @Delete('entries/:id')
    @HttpCode(204)
    async remove(@Req() req: ProgressRequest, @Param('id') id: string) {
      if (!UUID.test(id)) reject(404, 'NOT_FOUND');
      const { rows } = await db.query('DELETE FROM nutrition_entries WHERE id = $1 AND owner_user_id = $2 RETURNING id', [id, req.actor!]);
      if (!rows.length) reject(404, 'NOT_FOUND');
    }
  }

  @Module({ controllers: [ProgressNutritionController] })
  class ProgressNutritionModule {}
  return { module: ProgressNutritionModule };
}
