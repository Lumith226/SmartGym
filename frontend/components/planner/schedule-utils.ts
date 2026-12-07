import { Temporal } from '@js-temporal/polyfill';
import type { ExerciseCard } from '../../app/catalog';

/** One exercise of a day in the weekly planner. `id` is a row key, stable while editing. */
export type PlannerExercise = {
  id: string;
  exerciseId: string;
  slug: string;
  nameVi: string;
  sets: number;
  targetReps?: number;
  targetDurationSeconds?: number;
  targetWeightKg?: number;
  restSeconds: number;
};

/** One weekday slot (index 0 = Monday). A day with no exercises is a rest day. */
export type PlannerDay = {
  dayIndex: number;
  weekday: number; // 1 = Monday .. 7 = Sunday (ISO, as Workout schedules)
  shortLabel: string;
  fullLabel: string;
  title: string;
  exercises: PlannerExercise[];
};

export type ProgramCategoryDto = { id: string; nameVi: string; descriptionVi: string; sortOrder: number; isActive: boolean };

export type ProgramTemplateDto = {
  id: string;
  title: string;
  subtitle: string;
  level: string;
  daysPerWeek: number;
  durationWeeks: number;
  focus: string;
  schedule: unknown;
  lifecycle?: string;
  sortOrder?: number;
  recommendedTier?: string | null;
  coverImageUrl?: string | null;
  equipmentSummary?: string | null;
  isFeatured?: boolean;
  categoryIds?: string[];
};

export const WEEK = [
  { shortLabel: 'T2', fullLabel: 'Thứ Hai' },
  { shortLabel: 'T3', fullLabel: 'Thứ Ba' },
  { shortLabel: 'T4', fullLabel: 'Thứ Tư' },
  { shortLabel: 'T5', fullLabel: 'Thứ Năm' },
  { shortLabel: 'T6', fullLabel: 'Thứ Sáu' },
  { shortLabel: 'T7', fullLabel: 'Thứ Bảy' },
  { shortLabel: 'CN', fullLabel: 'Chủ Nhật' },
] as const;

export const isRest = (day: PlannerDay) => day.exercises.length === 0;

export function emptyWeek(): PlannerDay[] {
  return WEEK.map((w, i) => ({ dayIndex: i, weekday: i + 1, ...w, title: 'Nghỉ', exercises: [] }));
}

let rowCounter = 0;
export const rowId = () => `r${Date.now().toString(36)}${(rowCounter++).toString(36)}`;

const clamp = (value: unknown, min: number, max: number, fallback: number) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.max(min, Math.min(max, Math.round(n))) : fallback;
};

/** A Catalog template schedule (7 slots, Monday first) as planner days. */
export function templateDays(raw: unknown): PlannerDay[] {
  const week = emptyWeek();
  if (!Array.isArray(raw)) return week;
  return week.map((shell, idx) => {
    const d = (raw[idx] && typeof raw[idx] === 'object' ? raw[idx] : {}) as Record<string, unknown>;
    const exercises = (Array.isArray(d.exercises) ? d.exercises : [])
      .filter((e): e is Record<string, unknown> => Boolean(e && typeof e === 'object') && typeof (e as Record<string, unknown>).exerciseId === 'string')
      .map(e => ({
        id: rowId(),
        exerciseId: String(e.exerciseId),
        slug: String(e.slug ?? e.exerciseId),
        nameVi: String(e.nameVi ?? 'Bài tập'),
        sets: clamp(e.sets, 1, 30, 3),
        targetReps: typeof e.targetReps === 'number' && e.targetReps > 0 ? clamp(e.targetReps, 1, 200, 10) : undefined,
        targetDurationSeconds: typeof e.targetDurationSeconds === 'number' && e.targetDurationSeconds > 0 ? clamp(e.targetDurationSeconds, 1, 3600, 30) : undefined,
        targetWeightKg: typeof e.targetWeightKg === 'number' && e.targetWeightKg > 0 ? e.targetWeightKg : undefined,
        restSeconds: Math.max(0, Math.min(600, Number(e.restSeconds ?? 60) || 0)),
      }));
    const title = typeof d.title === 'string' && d.title.trim() ? d.title.trim() : shell.title;
    return { ...shell, title: exercises.length ? title : 'Nghỉ', exercises };
  });
}

export function formatPrescription(ex: Pick<PlannerExercise, 'sets' | 'targetReps' | 'targetDurationSeconds' | 'targetWeightKg'>): string {
  const base = ex.targetDurationSeconds ? `${ex.sets} × ${ex.targetDurationSeconds}s` : `${ex.sets} × ${ex.targetReps ?? 10}`;
  return ex.targetWeightKg ? `${base} @ ${ex.targetWeightKg}kg` : base;
}

/** Session length: work and rest of every set plus 5 minutes of warm-up, rounded to 5 (same as the Workout service). */
export function estimateMinutes(exercises: { sets: number; targetReps?: number; targetDurationSeconds?: number; restSeconds?: number }[]): number {
  if (exercises.length === 0) return 0;
  const seconds = exercises.reduce((sum, ex) => sum + ex.sets * ((ex.targetDurationSeconds ?? (ex.targetReps ?? 10) * 3) + (ex.restSeconds ?? 60)), 0);
  return Math.max(10, Math.min(240, Math.round((seconds / 60 + 5) / 5) * 5));
}

/** Average session length of the training days, rounded to 5 minutes. */
export function averageMinutes(days: PlannerDay[]): number {
  const training = days.filter(d => !isRest(d));
  if (!training.length) return 0;
  return Math.round(training.reduce((sum, d) => sum + estimateMinutes(d.exercises), 0) / training.length / 5) * 5;
}

export function todayContext(timeZone: string): { todayIso: string; todayDayIndex: number } {
  try {
    const plain = Temporal.Now.plainDateISO(timeZone);
    return { todayIso: plain.toString(), todayDayIndex: plain.dayOfWeek - 1 };
  } catch {
    const d = new Date();
    return { todayIso: d.toISOString().slice(0, 10), todayDayIndex: (d.getDay() + 6) % 7 };
  }
}

const VI_WEEKDAYS = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
export function vietnameseDate(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  const day = new Date(iso + 'T00:00:00Z').getUTCDay();
  return `${VI_WEEKDAYS[day]}, ${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
}
export const shortDate = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
export const addDays = (iso: string, days: number) => Temporal.PlainDate.from(iso).add({ days }).toString();

export const imageOf = (exercise?: ExerciseCard) => exercise?.media?.find(m => m.kind === 'IMAGE')?.url;

const WEIGHTS = ['dumbbell', 'barbell', 'cable', 'machine'];

/** Pose pictures (start first) and whether weights are used, for the guided session. */
export const sessionMedia = (exercises: ExerciseCard[]) => Object.fromEntries(exercises.map(e => [e.id, {
  frames: (e.media ?? []).filter(m => m.kind === 'IMAGE').sort((a, b) => Number(a.role === 'peak') - Number(b.role === 'peak')).map(m => m.url),
  weighted: (e.equipmentIds ?? []).some(id => WEIGHTS.includes(id)),
}]));

/** Picture of the first exercise that has one: programs have no cover of their own. */
export function coverOf(days: PlannerDay[], byId: Map<string, ExerciseCard>, fallback?: string | null): string | undefined {
  if (fallback) return fallback;
  for (const day of days) for (const ex of day.exercises) {
    const url = imageOf(byId.get(ex.exerciseId));
    if (url) return url;
  }
  return undefined;
}

/** The three muscles trained most often across the week. */
export function mainMuscles(days: PlannerDay[], byId: Map<string, ExerciseCard>, labels: Record<string, string>): string[] {
  const counts = new Map<string, number>();
  for (const d of days) for (const ex of d.exercises) {
    for (const m of byId.get(ex.exerciseId)?.primaryMuscleIds ?? []) counts.set(m, (counts.get(m) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([m]) => labels[m] ?? m);
}

export function newExercise(card: ExerciseCard, defaults: { sets: number; mode: 'reps' | 'seconds'; target: number; rest: number }): PlannerExercise {
  return {
    id: rowId(),
    exerciseId: card.id,
    slug: card.slug,
    nameVi: card.nameVi,
    sets: Math.max(1, Math.min(30, defaults.sets || 3)),
    ...(defaults.mode === 'seconds'
      ? { targetDurationSeconds: Math.max(1, Math.min(3600, defaults.target || 30)) }
      : { targetReps: Math.max(1, Math.min(200, defaults.target || 10)) }),
    restSeconds: Math.max(0, Math.min(600, defaults.rest)),
  };
}

/** Default copy name: "<template> (bản sao N)" with the smallest N not used yet. */
export function defaultCopyName(base: string, taken: string[]): string {
  const used = new Set(taken.map(n => n.trim().toLowerCase()));
  for (let n = 1; n <= 99; n += 1) {
    const name = `${base} (bản sao ${n})`.slice(0, 60);
    if (!used.has(name.toLowerCase())) return name;
  }
  return `${base} (bản sao)`.slice(0, 60);
}
