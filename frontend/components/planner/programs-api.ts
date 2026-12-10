import type { ExerciseCard } from '../../app/catalog';
import { emptyWeek, rowId, type PlannerDay } from './schedule-utils';

/** Workout program as `GET /api/v1/workout-programs/{id}` returns it (ADR 0033). */
export type WorkoutProgram = {
  id: string;
  name: string;
  sourceTemplateId?: string;
  durationWeeks: number;
  status: 'ACTIVE' | 'ARCHIVED';
  version: number;
  createdAt: string;
  updatedAt: string;
  days: {
    weekday: number;
    planId: string;
    title: string;
    exercises: { exerciseId: string; exerciseNameVi: string; sets: number; targetReps?: number; targetDurationSeconds?: number; restSeconds?: number }[];
  }[];
  /** End date of a schedule that already finished (no schedule is running). */
  endedOn?: string;
  schedule?: { startDate: string; endDate?: string; startLocalTime: string; timeZone: string; scheduleIds: string[];variedTimes?:boolean };
};

export type ApiResult<T> = { ok: boolean; status: number; data: T | null; code?: string; detail?: string };

export async function apiJson<T>(url: string, options: { method?: string; body?: unknown; idempotencyKey?: string; ifMatch?: string } = {}): Promise<ApiResult<T>> {
  const headers: Record<string, string> = { accept: 'application/json' };
  if (options.method && options.method !== 'GET') headers['x-smartgym-csrf'] = '1';
  if (options.body !== undefined) headers['content-type'] = 'application/json';
  if (options.idempotencyKey) headers['idempotency-key'] = options.idempotencyKey;
  if (options.ifMatch) headers['if-match'] = options.ifMatch;
  try {
    const res = await fetch(url, { method: options.method ?? 'GET', credentials: 'same-origin', headers, cache: 'no-store',
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined });
    const text = await res.text();
    let parsed: Record<string, unknown> | null = null;
    try { parsed = text ? JSON.parse(text) : null; } catch { parsed = null; }
    return { ok: res.ok, status: res.status, data: parsed as T | null, code: typeof parsed?.code === 'string' ? parsed.code : undefined, detail: typeof (parsed as { detail?: unknown } | null)?.detail === 'string' ? (parsed as { detail: string }).detail : undefined };
  } catch {
    return { ok: false, status: 0, data: null, code: 'NETWORK_ERROR' };
  }
}

export function newIdempotencyKey(prefix: string): string {
  const rand = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${rand}`.slice(0, 120);
}

const BASE = '/api/v1/workout-programs';
const tag = (version: number) => `"v${version}"`;

export type ProgramDraft = { name: string; durationWeeks: number; sourceTemplateId?: string; days: PlannerDay[] };

/** Request body: only training days are stored; rest days are simply absent. */
export function toInput(draft: ProgramDraft) {
  return {
    name: draft.name.trim().slice(0, 60) || 'Kế hoạch của tôi',
    durationWeeks: draft.durationWeeks,
    ...(draft.sourceTemplateId ? { sourceTemplateId: draft.sourceTemplateId } : {}),
    days: draft.days.filter(d => d.exercises.length).map(d => ({
      weekday: d.weekday,
      title: (d.title.trim() || `Buổi ${d.fullLabel}`).slice(0, 50),
      exercises: d.exercises.slice(0, 40).map(ex => ({
        exerciseId: ex.exerciseId,
        sets: Math.max(1, Math.min(30, ex.sets)),
        ...(ex.targetDurationSeconds ? { targetDurationSeconds: ex.targetDurationSeconds } : { targetReps: ex.targetReps ?? 10 }),
        restSeconds: ex.restSeconds,
      })),
    })),
  };
}

/** A saved program as the seven planner days. */
export function programDays(program: WorkoutProgram, byId: Map<string, ExerciseCard>): PlannerDay[] {
  return emptyWeek().map(shell => {
    const day = program.days.find(d => d.weekday === shell.weekday);
    if (!day) return shell;
    return {
      ...shell,
      title: day.title,
      exercises: day.exercises.map(ex => ({
        id: rowId(),
        exerciseId: ex.exerciseId,
        slug: byId.get(ex.exerciseId)?.slug ?? ex.exerciseId,
        nameVi: byId.get(ex.exerciseId)?.nameVi ?? ex.exerciseNameVi,
        sets: ex.sets,
        targetReps: ex.targetReps,
        targetDurationSeconds: ex.targetDurationSeconds,
        restSeconds: ex.restSeconds ?? 60,
      })),
    };
  });
}

export const programsApi = {
  list: (status: 'ACTIVE' | 'ARCHIVED' = 'ACTIVE') => apiJson<{ items: WorkoutProgram[]; nextCursor: string | null }>(`${BASE}?status=${status}&limit=50`),
  get: (id: string) => apiJson<WorkoutProgram>(`${BASE}/${encodeURIComponent(id)}`),
  create: (draft: ProgramDraft, key: string) => apiJson<WorkoutProgram>(BASE, { method: 'POST', body: toInput(draft), idempotencyKey: key }),
  replace: (program: WorkoutProgram, draft: ProgramDraft) =>
    apiJson<WorkoutProgram>(`${BASE}/${program.id}`, { method: 'PUT', body: toInput(draft), ifMatch: tag(program.version) }),
  apply: (id: string, body: { timeZone: string; startDate: string; startLocalTime: string }) =>
    apiJson<WorkoutProgram>(`${BASE}/${id}/apply`, { method: 'POST', body }),
  unapply: (id: string) => apiJson<WorkoutProgram>(`${BASE}/${id}/unapply`, { method: 'POST' }),
  restore: (program: WorkoutProgram) => apiJson<WorkoutProgram>(`${BASE}/${program.id}/restore`, { method: 'POST', ifMatch: tag(program.version) }),
  archive: (program: WorkoutProgram) => apiJson<null>(`${BASE}/${program.id}`, { method: 'DELETE', ifMatch: tag(program.version) }),
};

/** Vietnamese message for a failed program call. */
export function programError(result: ApiResult<unknown>): string {
  switch (result.code) {
    case 'SCHEDULE_OVERLAP': return result.detail?.startsWith('Trùng với') ? result.detail : 'Giờ này trùng với một buổi tập khác trong lịch. Hãy chọn giờ hoặc ngày khác.';
    case 'PROGRAM_ALREADY_APPLIED': return 'Kế hoạch này đã có lịch đang chạy.';
    case 'PROGRAM_EMPTY': return 'Kế hoạch chưa có buổi tập nào để xếp lịch.';
    case 'ACTIVE_SCHEDULE_EXISTS': return 'Kế hoạch còn lịch đang chạy. Hủy lịch trước khi lưu trữ.';
    case 'VERSION_MISMATCH': return 'Kế hoạch vừa được sửa ở nơi khác. Tải lại trang để xem bản mới nhất.';
    case 'EXERCISE_UNAVAILABLE': return 'Có bài tập không còn trong thư viện. Hãy thay bằng bài khác.';
    case 'SCHEDULE_IN_PAST': return 'Ngày bắt đầu đã qua. Hãy chọn từ hôm nay trở đi.';
    case 'INVALID_SCHEDULE': return 'Ngày hoặc giờ chưa hợp lệ.';
    case 'NETWORK_ERROR': return 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.';
    default: return result.status === 401 ? 'Phiên đăng nhập đã hết. Hãy đăng nhập lại.' : `Chưa thực hiện được (${result.code ?? result.status}). Thử lại sau ít phút.`;
  }
}
