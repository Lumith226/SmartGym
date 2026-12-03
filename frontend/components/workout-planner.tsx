'use client';

import * as React from 'react';
import Link from 'next/link';
import { Temporal } from '@js-temporal/polyfill';
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CalendarPlus,
  Check,
  CheckCircle2,
  ChevronRight,
  Dumbbell,
  Loader2,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { type ExerciseCard } from '../app/catalog';
import { cn } from '../lib/utils';
import {
  ActiveWorkoutSession,
  type ExerciseHistoryStats,
} from './active-workout-session';

export type TemplateExercise = {
  id?: string;
  exerciseId: string;
  slug: string;
  nameVi: string;
  sets: number;
  targetReps?: number;
  targetDurationSeconds?: number;
  targetWeightKg?: number;
  restSeconds: number;
  done?: boolean;
};

export type TemplateDay = {
  dayIndex: number;
  shortLabel: string;
  fullLabel: string;
  weekday: number; // 1=Mon .. 7=Sun
  title: string;
  durationMin: number;
  isRest?: boolean;
  exercises: TemplateExercise[];
};

export type ProgramCategoryDto = {
  id: string;
  nameVi: string;
  descriptionVi: string;
  sortOrder: number;
  isActive: boolean;
};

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

type ProgressLogItem = {
  id: string;
  performedAt: string;
  sets: {
    exerciseId: string;
    repetitions?: number;
    durationSeconds?: number;
    weightKg?: number;
  }[];
};

const DEFAULT_WEEK_SHELL: TemplateDay[] = [
  { dayIndex: 0, shortLabel: 'T2', fullLabel: 'Thứ Hai', weekday: 1, title: 'Nghỉ', durationMin: 0, isRest: true, exercises: [] },
  { dayIndex: 1, shortLabel: 'T3', fullLabel: 'Thứ Ba', weekday: 2, title: 'Nghỉ', durationMin: 0, isRest: true, exercises: [] },
  { dayIndex: 2, shortLabel: 'T4', fullLabel: 'Thứ Tư', weekday: 3, title: 'Nghỉ', durationMin: 0, isRest: true, exercises: [] },
  { dayIndex: 3, shortLabel: 'T5', fullLabel: 'Thứ Năm', weekday: 4, title: 'Nghỉ', durationMin: 0, isRest: true, exercises: [] },
  { dayIndex: 4, shortLabel: 'T6', fullLabel: 'Thứ Sáu', weekday: 5, title: 'Nghỉ', durationMin: 0, isRest: true, exercises: [] },
  { dayIndex: 5, shortLabel: 'T7', fullLabel: 'Thứ Bảy', weekday: 6, title: 'Nghỉ', durationMin: 0, isRest: true, exercises: [] },
  { dayIndex: 6, shortLabel: 'CN', fullLabel: 'Chủ Nhật', weekday: 7, title: 'Nghỉ', durationMin: 0, isRest: true, exercises: [] },
];

const DRAFT_STORAGE_KEY = 'smartgym_planner_draft_v3';

function normalizeSchedule(raw: unknown): TemplateDay[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_WEEK_SHELL.map(d => ({ ...d, exercises: [] }));
  }
  return DEFAULT_WEEK_SHELL.map((shell, idx) => {
    const rawItem = raw[idx];
    const d = (rawItem && typeof rawItem === 'object' ? rawItem : {}) as Record<string, unknown>;
    const rawEx = Array.isArray(d.exercises) ? d.exercises : [];
    const exercises: TemplateExercise[] = rawEx
      .filter((e): e is Record<string, unknown> => Boolean(e && typeof e === 'object'))
      .map((e, exIdx) => ({
        id: typeof e.id === 'string' && e.id ? e.id : `d${idx}-e${exIdx}-${String(e.exerciseId ?? '')}`,
        exerciseId: String(e.exerciseId ?? ''),
        slug: String(e.slug ?? ''),
        nameVi: String(e.nameVi ?? 'Bài tập'),
        sets: Math.max(1, Math.min(20, Number(e.sets) || 3)),
        targetReps: typeof e.targetReps === 'number' && e.targetReps > 0 ? e.targetReps : undefined,
        targetDurationSeconds:
          typeof e.targetDurationSeconds === 'number' && e.targetDurationSeconds > 0
            ? e.targetDurationSeconds
            : undefined,
        targetWeightKg: typeof e.targetWeightKg === 'number' && e.targetWeightKg > 0 ? e.targetWeightKg : undefined,
        restSeconds: Math.max(0, Math.min(600, Number(e.restSeconds) || 60)),
        done: Boolean(e.done),
      }))
      .filter(e => e.exerciseId.length > 0);
    return {
      dayIndex: idx,
      shortLabel: shell.shortLabel,
      fullLabel: shell.fullLabel,
      weekday: shell.weekday,
      title: typeof d.title === 'string' && d.title ? d.title : shell.title,
      durationMin: Math.max(0, Math.min(240, Number(d.durationMin) || (exercises.length ? 45 : 0))),
      isRest: typeof d.isRest === 'boolean' ? d.isRest : exercises.length === 0,
      exercises,
    };
  });
}

function formatPrescription(ex: TemplateExercise): string {
  const base = ex.targetDurationSeconds
    ? `${ex.sets} × ${ex.targetDurationSeconds}s`
    : `${ex.sets} × ${ex.targetReps ?? 10}`;
  return ex.targetWeightKg ? `${base} @ ${ex.targetWeightKg}kg` : base;
}

function todayContext(timeZone: string): { todayIso: string; todayDayIndex: number } {
  try {
    const plain = Temporal.Now.plainDateISO(timeZone);
    return { todayIso: plain.toString(), todayDayIndex: plain.dayOfWeek - 1 }; // 0=Mon .. 6=Sun
  } catch {
    const d = new Date();
    const dow = (d.getDay() + 6) % 7;
    return { todayIso: d.toISOString().slice(0, 10), todayDayIndex: dow };
  }
}

function newIdempotencyKey(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${rand}`.slice(0, 120);
}

async function apiJson<T>(
  url: string,
  options: { method?: string; body?: unknown; idempotencyKey?: string; ifMatch?: string } = {},
): Promise<{ ok: boolean; status: number; data: T | null; code?: string }> {
  const headers: Record<string, string> = { accept: 'application/json' };
  if (options.method && options.method !== 'GET') headers['x-smartgym-csrf'] = '1';
  if (options.body !== undefined) headers['content-type'] = 'application/json';
  if (options.idempotencyKey) headers['idempotency-key'] = options.idempotencyKey;
  if (options.ifMatch) headers['if-match'] = options.ifMatch;
  const res = await fetch(url, {
    method: options.method ?? 'GET',
    credentials: 'same-origin',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    cache: 'no-store',
  });
  const text = await res.text();
  let parsed: Record<string, unknown> | null = null;
  try {
    parsed = text ? (JSON.parse(text) as Record<string, unknown>) : null;
  } catch {
    parsed = null;
  }
  return {
    ok: res.ok,
    status: res.status,
    data: parsed as T | null,
    code: typeof parsed?.code === 'string' ? parsed.code : undefined,
  };
}

function buildHistoryFromLogs(logs: ProgressLogItem[]): {
  historyMap: Record<string, ExerciseHistoryStats>;
  weeklySessionCount: number;
  recentExerciseIds: Set<string>;
} {
  const historyMap: Record<string, ExerciseHistoryStats> = {};
  const weekAgoMs = Date.now() - 7 * 86_400_000;
  let weeklySessionCount = 0;
  const recentExerciseIds = new Set<string>();

  for (const log of logs) {
    const isThisWeek = Date.parse(log.performedAt) >= weekAgoMs;
    if (isThisWeek) weeklySessionCount += 1;
    const perExVol = new Map<string, number>();

    for (const s of log.sets ?? []) {
      if (isThisWeek) recentExerciseIds.add(s.exerciseId);
      const cur = historyMap[s.exerciseId] ?? {
        maxWeightKg: 0,
        maxReps: 0,
        maxSessionVolume: 0,
      };
      // logs come newest-first, so first occurrence sets last*
      if (cur.lastReps === undefined && typeof s.repetitions === 'number') cur.lastReps = s.repetitions;
      if (cur.lastWeightKg === undefined && typeof s.weightKg === 'number') cur.lastWeightKg = s.weightKg;
      if (cur.lastDurationSeconds === undefined && typeof s.durationSeconds === 'number') {
        cur.lastDurationSeconds = s.durationSeconds;
      }
      if (typeof s.weightKg === 'number' && s.weightKg > cur.maxWeightKg) cur.maxWeightKg = s.weightKg;
      if (typeof s.repetitions === 'number' && s.repetitions > cur.maxReps) cur.maxReps = s.repetitions;
      const vol = (s.repetitions ?? 0) * Math.max(0, s.weightKg ?? 0);
      perExVol.set(s.exerciseId, (perExVol.get(s.exerciseId) ?? 0) + vol);
      historyMap[s.exerciseId] = cur;
    }

    for (const [exId, vol] of perExVol.entries()) {
      if (vol > historyMap[exId].maxSessionVolume) {
        historyMap[exId].maxSessionVolume = vol;
      }
    }
  }

  return { historyMap, weeklySessionCount, recentExerciseIds };
}

const CUSTOM_TAB_ID = '__custom_plan__';

export function WorkoutPlanner({
  initialTemplates,
  initialCategories = [],
  initialTemplateId,
  initialAddExerciseId,
  catalogExercises,
  poseLinks = {},
  userTimeZone = 'Asia/Ho_Chi_Minh',
}: {
  initialTemplates: ProgramTemplateDto[];
  initialCategories?: ProgramCategoryDto[];
  initialTemplateId?: string;
  initialAddExerciseId?: string;
  catalogExercises: ExerciseCard[];
  poseLinks?: Record<string, string>;
  userTimeZone?: string;
}) {
  const templates = React.useMemo(() => {
    const customTab: ProgramTemplateDto = {
      id: CUSTOM_TAB_ID,
      title: 'Tự tạo kế hoạch của bạn',
      subtitle: 'Tự thiết kế lịch tập 7 ngày theo ý muốn bằng các bài tập từ thư viện SmartGym.',
      level: 'Tự chọn',
      daysPerWeek: 3,
      durationWeeks: 4,
      focus: 'Cá nhân hóa',
      schedule: DEFAULT_WEEK_SHELL,
    };
    return [...initialTemplates, customTab];
  }, [initialTemplates]);

  const [programId, setProgramId] = React.useState<string>(() => {
    if (initialAddExerciseId) return CUSTOM_TAB_ID;
    if (initialTemplateId && templates.some(t => t.id === initialTemplateId)) return initialTemplateId;
    return templates[0].id;
  });
  const { todayIso, todayDayIndex } = React.useMemo(() => todayContext(userTimeZone), [userTimeZone]);
  const [selectedDay, setSelectedDay] = React.useState<number>(todayDayIndex);
  const [draftDaysByProgram, setDraftDaysByProgram] = React.useState<Record<string, TemplateDay[]>>({});

  // Add exercise form state
  const [exSearch, setExSearch] = React.useState<string>('');
  const [selectedAddId, setSelectedAddId] = React.useState<string>(
    () => initialAddExerciseId ?? '',
  );
  const [quickAddId, setQuickAddId] = React.useState<string | null>(initialAddExerciseId ?? null);
  const [quickAddDoneMsg, setQuickAddDoneMsg] = React.useState<string | null>(null);
  const quickAddExercise = React.useMemo(
    () => (quickAddId ? catalogExercises.find(e => e.id === quickAddId) ?? null : null),
    [quickAddId, catalogExercises],
  );
  const [addSets, setAddSets] = React.useState<number>(3);
  const [addTargetMode, setAddTargetMode] = React.useState<'reps' | 'seconds'>('reps');
  const [addTargetVal, setAddTargetVal] = React.useState<number>(12);
  const [addWeightKg, setAddWeightKg] = React.useState<number>(0);
  const [addRest, setAddRest] = React.useState<number>(60);

  // Swap & Inline Edit exercise state
  const [swapTarget, setSwapTarget] = React.useState<{ dayIdx: number; exId: string; currentExerciseId: string } | null>(null);
  const [editTarget, setEditTarget] = React.useState<{ dayIdx: number; exId: string } | null>(null);
  const [hasSwitchedTab, setHasSwitchedTab] = React.useState<boolean>(false);

  // Focused single-day view & view/edit mode separation (Fitbod + MuscleWiki + Hevy)
  const [focusedDayIdx, setFocusedDayIdx] = React.useState<number>(todayDayIndex);
  const [editingDayIdx, setEditingDayIdx] = React.useState<number | null>(null);

  // Boostcamp-style Library vs Detail mode
  const [viewMode, setViewMode] = React.useState<'library' | 'detail'>(() =>
    initialTemplateId || initialAddExerciseId ? 'detail' : 'library',
  );
  const [libQuery, setLibQuery] = React.useState<string>('');
  const [libFilter, setLibFilter] = React.useState<'all' | 'featured' | 'beginner' | 'home' | 'muscle'>('all');

  // Active Workout Mode state
  const [activeDayIdx, setActiveDayIdx] = React.useState<number | null>(null);

  // Real backend state: progress history and bodyGoal from Flow 1
  const [historyMap, setHistoryMap] = React.useState<Record<string, ExerciseHistoryStats>>({});
  const [weeklySessionCount, setWeeklySessionCount] = React.useState<number>(0);
  const [recentExerciseIds, setRecentExerciseIds] = React.useState<Set<string>>(new Set());
  const [bodyGoal, setBodyGoal] = React.useState<{
    recommendedTemplateId: string;
    activityFactor: number;
    targetCalories: number;
  } | null>(null);

  // Per-day async feedback
  const [busyKey, setBusyKey] = React.useState<string | null>(null);
  const [dayFeedback, setDayFeedback] = React.useState<
    Record<number, { type: 'success' | 'error'; text: string; href?: string; linkLabel?: string }>
  >({});

  // Full-week apply drawer
  const [showApplyWeek, setShowApplyWeek] = React.useState<boolean>(false);
  const [applyStartDate, setApplyStartDate] = React.useState<string>(todayIso);
  const [applyStartTime, setApplyStartTime] = React.useState<string>('18:00');
  const [applyAutoSchedule, setApplyAutoSchedule] = React.useState<boolean>(true);
  const [applySummary, setApplySummary] = React.useState<{
    type: 'success' | 'error';
    text: string;
    nudge?: string;
    conflicts?: string[];
  } | null>(null);

  const loadBackendData = React.useCallback(async () => {
    const [logsRes, goalRes] = await Promise.all([
      apiJson<{ items: ProgressLogItem[] }>('/api/v1/progress/logs?limit=30'),
      apiJson<{ goal: { recommendedTemplateId?: string; activityFactor?: number; targetCalories?: number } | null }>(
        '/api/v1/progress/metrics/goal',
      ),
    ]);
    if (logsRes.ok && Array.isArray(logsRes.data?.items)) {
      const built = buildHistoryFromLogs(logsRes.data.items);
      setHistoryMap(built.historyMap);
      setWeeklySessionCount(built.weeklySessionCount);
      setRecentExerciseIds(built.recentExerciseIds);
    }
    if (goalRes.ok && goalRes.data?.goal?.recommendedTemplateId) {
      const g = goalRes.data.goal;
      const matchedTpl =
        templates.find(t => t.recommendedTier === g.recommendedTemplateId) ??
        templates.find(t => t.id === g.recommendedTemplateId);
      const resolvedId = matchedTpl?.id ?? g.recommendedTemplateId!;
      setBodyGoal({
        recommendedTemplateId: resolvedId,
        activityFactor: Number(g.activityFactor) || 1.55,
        targetCalories: Number(g.targetCalories) || 2000,
      });
      if (!initialTemplateId && !initialAddExerciseId && !hasSwitchedTab && matchedTpl) {
        setProgramId(resolvedId);
      }
    }
  }, [initialTemplateId, initialAddExerciseId, hasSwitchedTab, templates]);

  React.useEffect(() => {
    void loadBackendData();
  }, [loadBackendData]);

  React.useEffect(() => {
    try {
      const saved = window.localStorage.getItem(DRAFT_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') setDraftDaysByProgram(parsed);
      }
    } catch {}
  }, []);

  function persistDrafts(next: Record<string, TemplateDay[]>) {
    setDraftDaysByProgram(next);
    try {
      window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(next));
    } catch {}
  }

  const template = templates.find(t => t.id === programId) ?? templates[0];
  const baseDays = React.useMemo(() => normalizeSchedule(template.schedule), [template.schedule]);
  const days = draftDaysByProgram[template.id] ?? baseDays;

  const workoutDays = days.filter(d => !d.isRest && d.exercises.length > 0);
  const restDays = days.filter(d => d.isRest || d.exercises.length === 0);

  // Rotate 7 days starting from Today (Hôm nay -> Ngày mai -> ...)
  const orderedDays = React.useMemo(() => {
    return Array.from({ length: days.length }, (_, offset) => {
      const idx = (todayDayIndex + offset) % days.length;
      return { day: days[idx], dayIdx: idx, offset };
    });
  }, [days, todayDayIndex]);

  const todayEntry = orderedDays[0];
  const todayIsWorkout = Boolean(todayEntry && !todayEntry.day.isRest && todayEntry.day.exercises.length > 0);
  const nextWorkoutEntry = orderedDays.find(
    entry => !entry.day.isRest && entry.day.exercises.length > 0,
  );
  const primaryStartIdx = todayIsWorkout ? todayEntry.dayIdx : (nextWorkoutEntry?.dayIdx ?? -1);

  const completedDaysInDb = workoutDays.filter(d =>
    d.exercises.some(ex => recentExerciseIds.has(ex.exerciseId)),
  ).length;
  const weeklyProgressPct =
    workoutDays.length > 0
      ? Math.min(100, Math.round((Math.max(completedDaysInDb, weeklySessionCount) / workoutDays.length) * 100))
      : 0;

  function updateDay(dayIdx: number, updater: (day: TemplateDay) => TemplateDay) {
    const nextDays = days.map((d, i) => (i === dayIdx ? updater(d) : d));
    persistDrafts({ ...draftDaysByProgram, [template.id]: nextDays });
  }

  function moveDayTo(fromIdx: number, toIdx: number) {
    if (fromIdx === toIdx) return;
    const nextDays = days.map(d => ({ ...d }));
    const src = nextDays[fromIdx];
    const dst = nextDays[toIdx];
    // Swap workout payload while preserving weekday labels
    const srcContent = { title: src.title, durationMin: src.durationMin, isRest: src.isRest, exercises: src.exercises };
    const dstContent = { title: dst.title, durationMin: dst.durationMin, isRest: dst.isRest, exercises: dst.exercises };
    nextDays[fromIdx] = { ...src, ...dstContent };
    nextDays[toIdx] = { ...dst, ...srcContent };
    persistDrafts({ ...draftDaysByProgram, [template.id]: nextDays });
    setFocusedDayIdx(toIdx);
  }

  function swapExerciseInDay(dayIdx: number, rowId: string, newEx: ExerciseCard) {
    updateDay(dayIdx, day => ({
      ...day,
      exercises: day.exercises.map(ex =>
        ex.id === rowId
          ? {
              ...ex,
              exerciseId: newEx.id,
              slug: newEx.slug,
              nameVi: newEx.nameVi,
              restSeconds: newEx.restSeconds ?? ex.restSeconds,
            }
          : ex,
      ),
    }));
    setSwapTarget(null);
  }

  function removeExerciseOnDay(dayIdx: number, id: string) {
    updateDay(dayIdx, day => {
      const nextList = day.exercises.filter(ex => ex.id !== id);
      return { ...day, isRest: nextList.length === 0, exercises: nextList };
    });
  }

  function handleAddExercise(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedAddId) return;
    const found = catalogExercises.find(x => x.id === selectedAddId);
    if (!found) return;
    updateDay(selectedDay, day => ({
      ...day,
      isRest: false,
      title: day.isRest ? `Buổi tập ${day.fullLabel}` : day.title,
      durationMin: Math.max(30, day.durationMin || 45),
      exercises: [
        ...day.exercises,
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          exerciseId: found.id,
          slug: found.slug,
          nameVi: found.nameVi,
          sets: Math.max(1, Math.min(20, addSets)),
          targetReps: addTargetMode === 'reps' ? Math.max(1, Math.min(200, addTargetVal)) : undefined,
          targetDurationSeconds:
            addTargetMode === 'seconds' ? Math.max(5, Math.min(3600, addTargetVal)) : undefined,
          targetWeightKg: addWeightKg > 0 ? addWeightKg : undefined,
          restSeconds: Math.max(0, Math.min(600, addRest)),
          done: false,
        },
      ],
    }));
    setSelectedAddId('');
    setExSearch('');
  }

  function resetCurrentTemplate() {
    const copy = { ...draftDaysByProgram };
    delete copy[template.id];
    persistDrafts(copy);
    setDayFeedback({});
  }

  async function handleApplyWholeWeek(e: React.FormEvent) {
    e.preventDefault();
    if (workoutDays.length === 0) return;
    setBusyKey('apply-week');
    setApplySummary(null);
    let createdPlans = 0;
    let createdSchedules = 0;
    const conflicts: string[] = [];

    try {
      for (const day of workoutDays) {
        const planRes = await apiJson<{ id: string }>('/api/v1/workout-plans', {
          method: 'POST',
          body: {
            name: `${template.title} — ${day.shortLabel}: ${day.title}`.slice(0, 120),
            description: `Áp dụng cả tuần từ "${template.title}" (${day.fullLabel}).`,
            exercises: day.exercises.map(ex => ({
              exerciseId: ex.exerciseId,
              sets: ex.sets,
              ...(ex.targetDurationSeconds
                ? { targetDurationSeconds: ex.targetDurationSeconds }
                : { targetReps: ex.targetReps ?? 10 }),
              restSeconds: ex.restSeconds,
            })),
          },
          idempotencyKey: newIdempotencyKey(`week-plan-${day.weekday}`),
        });

        if (!planRes.ok || !planRes.data?.id) {
          conflicts.push(`${day.fullLabel}: lỗi tạo chương trình (${planRes.code ?? planRes.status})`);
          continue;
        }
        createdPlans += 1;

        if (applyAutoSchedule) {
          const schedRes = await apiJson<{ id: string }>('/api/v1/workout-schedules', {
            method: 'POST',
            body: {
              planId: planRes.data.id,
              recurrence: 'WEEKLY',
              timeZone: userTimeZone,
              startDate: applyStartDate,
              startLocalTime: applyStartTime,
              durationMinutes: Math.max(15, Math.min(240, day.durationMin || 45)),
              weekdays: [day.weekday],
            },
            idempotencyKey: newIdempotencyKey(`week-sched-${day.weekday}`),
          });
          if (schedRes.ok) createdSchedules += 1;
          else if (schedRes.status === 409) conflicts.push(`${day.fullLabel} (${applyStartTime}): bị trùng với lịch tập đã có`);
          else conflicts.push(`${day.fullLabel}: chưa đặt được lịch (${schedRes.code ?? schedRes.status})`);
        }
      }

      void loadBackendData();
      let nudge: string | undefined;
      if (bodyGoal) {
        const mismatchHigh = bodyGoal.activityFactor <= 1.25 && workoutDays.length >= 4;
        const mismatchMid = bodyGoal.activityFactor <= 1.45 && workoutDays.length >= 5;
        const mismatchLow = bodyGoal.activityFactor >= 1.7 && workoutDays.length <= 3;
        if (mismatchHigh || mismatchMid || mismatchLow) {
          nudge = `Lộ trình vừa áp dụng có ${workoutDays.length} buổi/tuần, khác với mức vận động bạn đã khai báo ở Công cụ. Bạn có thể cập nhật lại TDEE/Calo để ăn đủ năng lượng.`;
        }
      }
      setApplySummary({
        type: createdPlans > 0 ? 'success' : 'error',
        text: applyAutoSchedule
          ? `Đã tạo ${createdPlans}/${workoutDays.length} chương trình tập và lên lịch hằng tuần cho ${createdSchedules} buổi (tự động sinh 5 tuần & nhắc lịch).`
          : `Đã lưu ${createdPlans}/${workoutDays.length} chương trình tập vào tài khoản của bạn.`,
        nudge,
        conflicts: conflicts.length > 0 ? conflicts : undefined,
      });
    } finally {
      setBusyKey(null);
    }
  }

  // Recommend swap candidates matching same primaryMuscleIds or focusArea first
  function swapCandidatesFor(currentExerciseId: string): ExerciseCard[] {
    const current = catalogExercises.find(e => e.id === currentExerciseId);
    if (!current) return catalogExercises;
    const muscles = new Set(current.primaryMuscleIds ?? []);
    return [...catalogExercises]
      .filter(e => e.id !== currentExerciseId)
      .sort((a, b) => {
        const aMatch = (a.primaryMuscleIds ?? []).some(m => muscles.has(m)) ? 2 : a.focusArea === current.focusArea ? 1 : 0;
        const bMatch = (b.primaryMuscleIds ?? []).some(m => muscles.has(m)) ? 2 : b.focusArea === current.focusArea ? 1 : 0;
        return bMatch - aMatch;
      });
  }

  function openProgramDetail(id: string) {
    setHasSwitchedTab(true);
    setProgramId(id);
    setSelectedDay(todayDayIndex);
    setFocusedDayIdx(todayDayIndex);
    setEditingDayIdx(null);
    setDayFeedback({});
    setApplySummary(null);
    setSwapTarget(null);
    setEditTarget(null);
    setViewMode('detail');
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  const libraryPrograms = React.useMemo(() => {
    const q = libQuery.trim().toLowerCase();
    return initialTemplates.filter(p => {
      if (q) {
        const hay = `${p.title} ${p.subtitle} ${p.level} ${p.focus} ${p.equipmentSummary ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (libFilter === 'featured') return Boolean(p.isFeatured || bodyGoal?.recommendedTemplateId === p.id);
      if (libFilter === 'beginner') return /mới|beginner|mọi cấp/i.test(p.level);
      if (libFilter === 'home') return /nhà|bodyweight|không cần tạ/i.test(`${p.title} ${p.equipmentSummary ?? ''}`);
      if (libFilter === 'muscle') return /cơ|sức mạnh|phì đại|upper|push/i.test(`${p.title} ${p.focus}`);
      return true;
    });
  }, [initialTemplates, libQuery, libFilter, bodyGoal]);

  const featuredSpotlights = React.useMemo(() => {
    const list = initialTemplates.filter(
      p => p.id === bodyGoal?.recommendedTemplateId || p.isFeatured,
    );
    return [...list].sort((a, b) => {
      const aRec = a.id === bodyGoal?.recommendedTemplateId ? 0 : 1;
      const bRec = b.id === bodyGoal?.recommendedTemplateId ? 0 : 1;
      return aRec - bRec;
    });
  }, [initialTemplates, bodyGoal]);

  return (
    <div className="w-full pb-20">
      {/* ACTIVE WORKOUT FOCUS MODE */}
      {activeDayIdx !== null && days[activeDayIdx] && (
        <ActiveWorkoutSession
          templateTitle={template.title}
          dayLabel={days[activeDayIdx].fullLabel}
          dayTitle={days[activeDayIdx].title}
          exercises={days[activeDayIdx].exercises}
          historyMap={historyMap}
          poseLinks={poseLinks}
          onClose={() => setActiveDayIdx(null)}
          onSaved={(logId, exIds) => {
            const setIds = new Set(exIds);
            updateDay(activeDayIdx, day => ({
              ...day,
              exercises: day.exercises.map(ex => (setIds.has(ex.exerciseId) ? { ...ex, done: true } : ex)),
            }));
            setDayFeedback(prev => ({
              ...prev,
              [activeDayIdx]: {
                type: 'success',
                text: 'Đã hoàn thành & lưu vào Nhật ký tập luyện.',
                href: `/app/nhat-ky/${encodeURIComponent(logId)}`,
                linkLabel: 'Xem kết quả',
              },
            }));
            void loadBackendData();
          }}
        />
      )}

      {viewMode === 'library' ? (
        <>
          {/* ─── BOOSTCAMP-STYLE LIBRARY HERO + SEARCH ─── */}
          <div className="w-full border-b border-border bg-card/80 dark:bg-[#141414]">
            <header className="mx-auto max-w-[1240px] space-y-6 px-4 pt-8 pb-9 sm:px-6 lg:px-10">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#9c7200] dark:text-[#fcc100]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#fcc100]" />
                    <span>CHƯƠNG TRÌNH TẬP LUYỆN</span>
                  </span>
                  <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
                    Tìm lộ trình tập phù hợp với bạn
                  </h1>
                  <p className="max-w-2xl text-sm text-muted-foreground sm:text-base">
                    Chọn giáo án theo mục tiêu &amp; cấp độ hoặc tự thiết kế lịch 7 ngày riêng để bắt đầu tập ngay hôm nay.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href="/ke-hoach-tap/tu-tao"
                    className="inline-flex h-10 items-center gap-2 rounded-md bg-[#fcc100] px-4 text-xs font-bold text-black no-underline transition-colors hover:bg-[#ffd429]"
                  >
                    <Plus size={15} />
                    <span>Tự tạo kế hoạch</span>
                  </Link>
                </div>
              </div>

              {/* Search & Quick Filter Pills */}
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="relative flex-1 max-w-md">
                  <Search size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground" />
                  <input
                    type="search"
                    value={libQuery}
                    onChange={e => setLibQuery(e.target.value)}
                    placeholder="Tìm tên chương trình, nhóm cơ, tại nhà..."
                    className="h-10 w-full rounded-md border border-border bg-background pr-3 pl-9 text-sm text-foreground placeholder:text-muted-foreground focus:border-[#fcc100] focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      ['all', 'Tất cả'],
                      ['featured', 'Nổi bật'],
                      ['beginner', 'Người mới'],
                      ['home', 'Tại nhà'],
                      ['muscle', 'Tăng cơ'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setLibFilter(key)}
                      className={cn(
                        'h-8 cursor-pointer rounded-full border px-3.5 text-xs font-semibold transition-colors',
                        libFilter === key
                          ? 'border-[#fcc100] bg-[#fcc100] text-black'
                          : 'border-border bg-card text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </header>
          </div>

          <div className="mx-auto max-w-[1240px] space-y-10 px-4 pt-8 sm:px-6 lg:px-10">
            {/* FEATURED / RECOMMENDED SPOTLIGHT (Boostcamp-style horizontal accent cards) */}
            {!libQuery.trim() && libFilter === 'all' && featuredSpotlights.length > 0 && (
              <section aria-label="Chương trình nổi bật" className="space-y-4">
                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-bold tracking-tight text-foreground">
                      Đề xuất &amp; Nổi bật
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      Lộ trình phù hợp nhất để bắt đầu ngay hôm nay.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {featuredSpotlights.slice(0, 3).map(prog => {
                    const isRecommended = bodyGoal?.recommendedTemplateId === prog.id;
                    return (
                      <Link
                        key={`feat-${prog.id}`}
                        href={`/ke-hoach-tap/${encodeURIComponent(prog.id)}`}
                        className="group flex items-stretch overflow-hidden rounded-lg border border-border border-l-4 border-l-[#fcc100] bg-card text-left no-underline transition-all hover:border-[#fcc100] hover:shadow-md"
                      >
                        <div className="relative flex w-24 shrink-0 items-center justify-center bg-gradient-to-br from-[#2a2410] via-[#1c1c1c] to-[#121212] text-[#fcc100]">
                          {prog.coverImageUrl ? (
                            <img
                              src={prog.coverImageUrl}
                              alt={prog.title}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <Dumbbell size={26} />
                          )}
                        </div>
                        <div className="flex min-w-0 flex-1 flex-col justify-between gap-2 p-4">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="rounded bg-[#fcc100]/15 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[#9c7200] dark:text-[#fcc100]">
                                {isRecommended ? '★ ĐỀ XUẤT CHO BẠN' : 'NỔI BẬT'}
                              </span>
                              <span className="font-mono text-[10px] font-semibold uppercase text-muted-foreground">
                                {prog.level}
                              </span>
                            </div>
                            <h3 className="line-clamp-1 text-sm font-bold text-foreground group-hover:text-[#9c7200] dark:group-hover:text-[#fcc100]">
                              {prog.title}
                            </h3>
                            <p className="line-clamp-2 text-xs text-muted-foreground">
                              {prog.subtitle}
                            </p>
                          </div>
                          <div className="flex items-center justify-between border-t border-border/60 pt-2 font-mono text-[11px] text-muted-foreground">
                            <span>{prog.daysPerWeek} buổi/tuần · {prog.durationWeeks} tuần</span>
                            <span className="font-semibold text-[#9c7200] dark:text-[#fcc100]">Xem →</span>
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </section>
            )}

            {/* GROUPED CATEGORY SECTIONS (Hide empty categories automatically) */}
            {(() => {
              const activeCats = initialCategories.filter(c => c.isActive);
              const sections: { id: string; title: string; desc: string; items: ProgramTemplateDto[] }[] = [];
              const assignedIds = new Set<string>();

              for (const cat of activeCats) {
                const matched = libraryPrograms.filter(p => (p.categoryIds ?? []).includes(cat.id));
                if (matched.length > 0) {
                  matched.forEach(m => assignedIds.add(m.id));
                  sections.push({ id: cat.id, title: cat.nameVi, desc: cat.descriptionVi, items: matched });
                }
              }

              const unassigned = libraryPrograms.filter(p => !assignedIds.has(p.id));
              if (unassigned.length > 0) {
                sections.push({
                  id: '__other__',
                  title: sections.length === 0 ? 'Tất cả chương trình' : 'Chương trình khác',
                  desc: 'Các giáo án bổ sung trong thư viện SmartGym.',
                  items: unassigned,
                });
              }

              if (sections.length === 0) {
                return (
                  <div className="rounded-lg border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
                    Không tìm thấy chương trình nào khớp với từ khóa &ldquo;{libQuery}&rdquo;.
                  </div>
                );
              }

              return sections.map((sec, sIdx) => {
                const isLastSection = sIdx === sections.length - 1;
                return (
                  <section key={sec.id} className="space-y-4">
                    <div className="flex flex-wrap items-end justify-between gap-2">
                      <div>
                        <h2 className="text-lg font-bold tracking-tight text-foreground">
                          {sec.title}{' '}
                          <span className="ml-1 font-mono text-xs font-normal text-muted-foreground">
                            ({sec.items.length})
                          </span>
                        </h2>
                        {sec.desc && (
                          <p className="mt-0.5 text-xs text-muted-foreground">{sec.desc}</p>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                      {sec.items.map(prog => {
                        const isRec = bodyGoal?.recommendedTemplateId === prog.id;
                        return (
                          <Link
                            key={`${sec.id}-${prog.id}`}
                            href={`/ke-hoach-tap/${encodeURIComponent(prog.id)}`}
                            className="group flex flex-col overflow-hidden rounded-lg border border-border bg-card text-left no-underline transition-all hover:border-[#fcc100] hover:shadow-md"
                          >
                            {/* Cover header */}
                            <div className="relative flex h-32 w-full items-end justify-between overflow-hidden bg-gradient-to-br from-[#232323] via-[#181818] to-[#0f0f0f] p-4">
                              {prog.coverImageUrl && (
                                <img
                                  src={prog.coverImageUrl}
                                  alt={prog.title}
                                  className="absolute inset-0 h-full w-full object-cover opacity-55 transition-transform duration-300 group-hover:scale-105"
                                />
                              )}
                              <div className="relative z-10 flex flex-wrap items-center gap-1.5">
                                <span className="rounded bg-black/70 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-white backdrop-blur-xs">
                                  {prog.level}
                                </span>
                                {isRec && (
                                  <span className="inline-flex items-center gap-1 rounded bg-[#fcc100] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-black">
                                    <Star size={10} fill="currentColor" /> Đề xuất
                                  </span>
                                )}
                              </div>
                              <Dumbbell size={28} className="relative z-10 text-[#fcc100]/75" />
                            </div>

                            {/* Body */}
                            <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                              <div className="space-y-1.5">
                                <h3 className="line-clamp-1 text-base font-bold text-foreground group-hover:text-[#9c7200] dark:group-hover:text-[#fcc100]">
                                  {prog.title}
                                </h3>
                                <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                                  {prog.subtitle}
                                </p>
                              </div>

                              <div className="space-y-1.5 border-t border-border/60 pt-3">
                                <div className="flex items-center justify-between font-mono text-[11px] text-muted-foreground">
                                  <span>{prog.daysPerWeek} buổi/tuần · {prog.durationWeeks} tuần</span>
                                  <span className="font-semibold text-foreground">{prog.focus}</span>
                                </div>
                                <p className="truncate text-[11px] text-muted-foreground">
                                  Thiết bị: {prog.equipmentSummary || 'Phòng gym'}
                                </p>
                              </div>
                            </div>
                          </Link>
                        );
                      })}

                      {/* Fill last grid nicely with Custom Program CTA */}
                      {isLastSection && !libQuery.trim() && libFilter === 'all' && (
                        <Link
                          href="/ke-hoach-tap/tu-tao"
                          className="group flex min-h-[240px] flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed border-[#fcc100]/50 bg-[#fcc100]/5 p-6 text-center no-underline transition-colors hover:border-[#fcc100] hover:bg-[#fcc100]/10"
                        >
                          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#fcc100] text-black transition-transform group-hover:scale-105">
                            <Plus size={22} />
                          </span>
                          <div className="space-y-1">
                            <h3 className="text-sm font-bold text-foreground">
                              Tự tạo kế hoạch của riêng bạn
                            </h3>
                            <p className="max-w-xs text-xs text-muted-foreground">
                              Tự chọn bài tập từ thư viện, sắp lịch 7 ngày và áp dụng vào Lịch tập cá nhân.
                            </p>
                          </div>
                        </Link>
                      )}
                    </div>
                  </section>
                );
              });
            })()}
          </div>
        </>
      ) : (
        <>
      {/* ─── BAND 1: HERO (DETAIL MODE) ─── */}
      <div className="w-full border-b border-border bg-card/80 dark:bg-[#1a1a1a]">
        <header className="mx-auto flex max-w-[1240px] flex-col gap-5 px-4 pt-6 pb-10 sm:px-6 lg:flex-row lg:items-end lg:justify-between lg:px-10">
          <div className="space-y-3">
            <Link
              href="/ke-hoach-tap"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9c7200] no-underline hover:underline dark:text-[#fcc100]"
            >
              <ArrowLeft size={14} />
              <span>Tất cả chương trình</span>
            </Link>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-[4px] bg-[#fcc100]/15 px-2.5 py-0.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#9c7200] dark:text-[#fcc100]">
                {template.level}
              </span>
              <span className="rounded-[4px] bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                {template.id === CUSTOM_TAB_ID ? 'TỰ THIẾT KẾ' : 'GIÁO ÁN CHUẨN'}
              </span>
              <span className="rounded-[4px] bg-muted px-2.5 py-0.5 font-mono text-[11px] font-semibold text-foreground">
                {workoutDays.length || template.daysPerWeek} buổi/tuần · {template.durationWeeks} tuần
              </span>
              <span className="font-mono text-xs text-muted-foreground">
                Tuần này: <strong className="text-foreground">{weeklySessionCount}</strong> buổi đã ghi nhật ký ({weeklyProgressPct}%)
              </span>
            </div>

            <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
              {template.title}
            </h1>
            <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              {template.subtitle}
            </p>

            {/* Weekly Progression Bar */}
            <div className="max-w-md pt-1">
              <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-[#fcc100] transition-all duration-500"
                  style={{ width: `${weeklyProgressPct}%` }}
                />
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            {template.id !== CUSTOM_TAB_ID && (
              <Link
                href={'/app/lich?planId=' + encodeURIComponent(template.id)}
                className="inline-flex h-10 items-center gap-2 rounded-[4px] border border-[#fcc100]/60 bg-[#fcc100]/10 px-4 text-sm font-semibold text-foreground no-underline transition-colors hover:bg-[#fcc100]/20"
              >
                <CalendarPlus size={15} aria-hidden="true" />
                <span>Đặt lịch tập</span>
              </Link>
            )}
            {primaryStartIdx >= 0 && (
              <button
                type="button"
                onClick={() => setActiveDayIdx(primaryStartIdx)}
                className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-[4px] bg-[#fcc100] px-5 text-sm font-bold text-black transition-colors hover:bg-[#ffd429]"
              >
                <Play size={15} fill="currentColor" aria-hidden="true" />
                <span>
                  {todayIsWorkout
                    ? `Bắt đầu tập hôm nay (${todayEntry.day.shortLabel})`
                    : `Tập sớm buổi kế tiếp (${nextWorkoutEntry?.day.shortLabel})`}
                </span>
              </button>
            )}
            <button
              type="button"
              disabled={workoutDays.length === 0}
              onClick={() => {
                setShowApplyWeek(v => !v);
                setApplySummary(null);
              }}
              className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-[4px] border border-border bg-card px-4 text-sm font-semibold text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-45"
            >
              <CalendarPlus size={15} aria-hidden="true" />
              <span>Áp dụng cả tuần</span>
            </button>
            {draftDaysByProgram[template.id] && (
              <button
                type="button"
                onClick={resetCurrentTemplate}
                className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-[4px] border border-border bg-transparent px-3.5 text-xs font-semibold text-muted-foreground transition-colors hover:border-foreground hover:text-foreground"
              >
                <RotateCcw size={13} aria-hidden="true" />
                <span>Khôi phục mẫu</span>
              </button>
            )}
          </div>
        </header>
      </div>

      {/* ─── BAND 2: BODY CONTAINER ─── */}
      <div className="mx-auto max-w-[1240px] space-y-10 px-4 pt-8 sm:px-6 lg:px-10">
        {/* QUICK-ADD BANNER FROM LIBRARY / BODY MAP (?add=<exerciseId>) */}
        {quickAddExercise && (
          <section
            aria-label="Thêm nhanh bài tập từ Thư viện"
            className="rounded-[4px] border border-[#fcc100] bg-[#fcc100]/10 p-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#9c7200] dark:text-[#fcc100]">
                  THÊM TỪ THƯ VIỆN BÀI TẬP
                </span>
                <h2 className="text-base font-bold text-foreground">
                  Chọn ngày trong tuần để thêm &ldquo;{quickAddExercise.nameVi}&rdquo;
                </h2>
                <p className="text-xs text-muted-foreground">
                  Bấm 1 ngày bên dưới để thêm ngay ({addSets} hiệp × {addTargetVal} {addTargetMode === 'seconds' ? 'giây' : 'lần'}, nghỉ {quickAddExercise.restSeconds ?? 60}s).
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setQuickAddId(null);
                  setQuickAddDoneMsg(null);
                }}
                aria-label="Đóng khung thêm nhanh"
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-muted"
              >
                <X size={15} />
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              {days.map((d, idx) => (
                <button
                  key={d.shortLabel}
                  type="button"
                  onClick={() => {
                    updateDay(idx, day => ({
                      ...day,
                      isRest: false,
                      title: day.isRest ? `Buổi tập ${day.fullLabel}` : day.title,
                      durationMin: Math.max(30, day.durationMin || 45),
                      exercises: [
                        ...day.exercises,
                        {
                          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                          exerciseId: quickAddExercise.id,
                          slug: quickAddExercise.slug,
                          nameVi: quickAddExercise.nameVi,
                          sets: Math.max(1, Math.min(20, addSets)),
                          targetReps: addTargetMode === 'reps' ? Math.max(1, Math.min(200, addTargetVal)) : undefined,
                          targetDurationSeconds:
                            addTargetMode === 'seconds' ? Math.max(5, Math.min(3600, addTargetVal)) : undefined,
                          restSeconds: quickAddExercise.restSeconds ?? 60,
                          done: false,
                        },
                      ],
                    }));
                    setQuickAddDoneMsg(`Đã thêm "${quickAddExercise.nameVi}" vào ${d.fullLabel} (${template.title})!`);
                  }}
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[4px] border border-border bg-card px-3.5 text-xs font-bold text-foreground transition-colors hover:border-[#fcc100] hover:bg-[#fcc100] hover:text-black"
                >
                  <Plus size={12} />
                  <span>{d.fullLabel}</span>
                </button>
              ))}
            </div>

            {quickAddDoneMsg && (
              <p role="status" className="mt-3 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                ✓ {quickAddDoneMsg}
              </p>
            )}
          </section>
        )}

        {/* APPLY FULL WEEK MODAL */}
        {showApplyWeek && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Lên lịch cả tuần"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
            onClick={e => {
              if (e.target === e.currentTarget) setShowApplyWeek(false);
            }}
          >
            <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-2xl">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#9c7200] dark:text-[#fcc100]">
                    <CalendarPlus size={13} aria-hidden="true" />
                    <span>Lên lịch cả tuần</span>
                  </span>
                  <h2 className="text-lg font-bold tracking-tight text-foreground">
                    {template.title}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Tự động xếp {workoutDays.length} buổi tập vào Lịch tập của bạn.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowApplyWeek(false)}
                  aria-label="Đóng hộp thoại"
                  className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={handleApplyWholeWeek} className="mt-5 space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1.5 text-xs font-semibold text-foreground">
                    <span className="block text-muted-foreground">Bắt đầu từ ngày</span>
                    <input
                      type="date"
                      required
                      value={applyStartDate}
                      onChange={e => setApplyStartDate(e.target.value)}
                      className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm text-foreground focus:border-[#fcc100] focus:outline-none"
                    />
                  </label>

                  <label className="space-y-1.5 text-xs font-semibold text-foreground">
                    <span className="block text-muted-foreground">Giờ tập mỗi buổi</span>
                    <input
                      type="time"
                      required
                      value={applyStartTime}
                      onChange={e => setApplyStartTime(e.target.value)}
                      className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm text-foreground focus:border-[#fcc100] focus:outline-none"
                    />
                  </label>
                </div>

                <label className="flex cursor-pointer items-center justify-between rounded-md border border-border bg-muted/30 px-3.5 py-2.5 text-xs font-medium text-foreground">
                  <span>Lặp lại hằng tuần &amp; bật nhắc lịch</span>
                  <input
                    type="checkbox"
                    checked={applyAutoSchedule}
                    onChange={e => setApplyAutoSchedule(e.target.checked)}
                    className="h-4 w-4 accent-[#fcc100]"
                  />
                </label>

                <button
                  type="submit"
                  disabled={busyKey === 'apply-week' || workoutDays.length === 0}
                  className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-[#fcc100] px-5 text-sm font-bold text-black transition-colors hover:bg-[#ffd429] disabled:opacity-60"
                >
                  {busyKey === 'apply-week' ? (
                    <>
                      <Loader2 size={15} className="animate-spin" />
                      <span>Đang lên lịch...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={15} />
                      <span>Áp dụng ({workoutDays.length} buổi/tuần)</span>
                    </>
                  )}
                </button>
              </form>

              {applySummary && (
                <div
                  role="status"
                  className={cn(
                    'mt-4 rounded-md border px-3.5 py-3 text-xs',
                    applySummary.type === 'success'
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200'
                      : 'border-destructive/40 bg-destructive/10 text-destructive',
                  )}
                >
                  <p className="font-semibold">{applySummary.text}</p>
                  {applySummary.nudge && (
                    <p className="mt-1.5 rounded border border-[#fcc100]/40 bg-[#fcc100]/10 px-2.5 py-1.5 text-[11px] text-foreground">
                      💡 {applySummary.nudge}{' '}
                      <Link href="/cong-cu" className="font-bold underline">
                        Cập nhật TDEE →
                      </Link>
                    </p>
                  )}
                  {applySummary.conflicts && (
                    <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[11px] opacity-90">
                      {applySummary.conflicts.map(c => (
                        <li key={c}>{c}</li>
                      ))}
                    </ul>
                  )}
                  <div className="mt-2.5">
                    <Link href="/app/lich" className="inline-flex items-center gap-1 font-bold underline">
                      <span>Mở Lịch tập →</span>
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* 3. CUSTOM PLAN BUILDER (TOP OF TAB WHEN "TỰ TẠO KẾ HOẠCH CỦA BẠN" IS ACTIVE) */}
        {template.id === CUSTOM_TAB_ID && catalogExercises.length > 0 && (
          <section className="rounded-[4px] border border-[#fcc100]/50 bg-card p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#9c7200] dark:text-[#fcc100]">
                <Dumbbell size={14} className="text-[#fcc100]" aria-hidden="true" />
                <span>Thiết kế lịch tập riêng — Chọn ngày &amp; thêm bài tập</span>
              </div>
              <span className="text-[11px] text-muted-foreground">
                Thêm xong bạn có thể bấm &ldquo;Bắt đầu tập&rdquo; hoặc &ldquo;Áp dụng cả tuần&rdquo;.
              </span>
            </div>
            <form
              onSubmit={handleAddExercise}
              className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[120px_160px_1fr_76px_138px_84px_84px_auto] lg:items-end"
            >
              <label className="space-y-1">
                <span className="block text-[11px] font-semibold text-muted-foreground">Ngày tập</span>
                <select
                  aria-label="Chọn ngày tập"
                  value={selectedDay}
                  onChange={e => setSelectedDay(Number(e.target.value))}
                  className="h-10 w-full rounded-[4px] border border-border bg-background px-2.5 text-xs font-semibold text-foreground focus:border-[#fcc100] focus:outline-none"
                >
                  {days.map((d, idx) => (
                    <option key={d.shortLabel} value={idx}>
                      {d.fullLabel}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="block text-[11px] font-semibold text-muted-foreground">Tìm nhanh</span>
                <input
                  type="text"
                  value={exSearch}
                  onChange={e => setExSearch(e.target.value)}
                  placeholder="Gõ tên bài..."
                  className="h-10 w-full rounded-[4px] border border-border bg-background px-2.5 text-xs text-foreground placeholder:text-muted-foreground focus:border-[#fcc100] focus:outline-none"
                />
              </label>

              <label className="space-y-1">
                <span className="block text-[11px] font-semibold text-muted-foreground">Bài tập *</span>
                <select
                  aria-label="Chọn bài tập từ thư viện"
                  value={selectedAddId}
                  onChange={e => setSelectedAddId(e.target.value)}
                  className="h-10 w-full rounded-[4px] border border-border bg-background px-2.5 text-xs font-medium text-foreground focus:border-[#fcc100] focus:outline-none"
                >
                  <option value="">-- Chọn bài tập --</option>
                  {catalogExercises
                    .filter(ex => !exSearch.trim() || ex.nameVi.toLowerCase().includes(exSearch.trim().toLowerCase()))
                    .map(ex => (
                      <option key={ex.id} value={ex.id}>
                        {ex.nameVi}
                      </option>
                    ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="block text-[11px] font-semibold text-muted-foreground">Số hiệp</span>
                <input
                  type="number"
                  min={1}
                  max={20}
                  aria-label="Số hiệp"
                  value={addSets}
                  onChange={e => setAddSets(Number(e.target.value))}
                  className="h-10 w-full rounded-[4px] border border-border bg-background px-2 font-mono text-xs text-foreground focus:border-[#fcc100] focus:outline-none"
                />
              </label>

              <div className="space-y-1">
                <span className="block text-[11px] font-semibold text-muted-foreground">Mục tiêu</span>
                <div className="flex h-10 overflow-hidden rounded-[4px] border border-border bg-background">
                  <input
                    type="number"
                    min={1}
                    max={600}
                    aria-label="Số lần hoặc giây"
                    value={addTargetVal}
                    onChange={e => setAddTargetVal(Number(e.target.value))}
                    className="w-14 bg-transparent px-2 font-mono text-xs text-foreground focus:outline-none"
                  />
                  <select
                    aria-label="Đơn vị mục tiêu"
                    value={addTargetMode}
                    onChange={e => setAddTargetMode(e.target.value as 'reps' | 'seconds')}
                    className="flex-1 border-l border-border bg-muted/40 px-1.5 text-xs text-foreground focus:outline-none"
                  >
                    <option value="reps">lần</option>
                    <option value="seconds">giây</option>
                  </select>
                </div>
              </div>

              <label className="space-y-1">
                <span className="block text-[11px] font-semibold text-muted-foreground">Tạ (kg)</span>
                <input
                  type="number"
                  min={0}
                  max={500}
                  step="0.5"
                  aria-label="Tạ mục tiêu (kg)"
                  value={addWeightKg}
                  onChange={e => setAddWeightKg(Number(e.target.value))}
                  className="h-10 w-full rounded-[4px] border border-border bg-background px-2 font-mono text-xs text-foreground focus:border-[#fcc100] focus:outline-none"
                />
              </label>

              <label className="space-y-1">
                <span className="block text-[11px] font-semibold text-muted-foreground">Nghỉ (s)</span>
                <input
                  type="number"
                  min={0}
                  max={600}
                  aria-label="Nghỉ (giây)"
                  value={addRest}
                  onChange={e => setAddRest(Number(e.target.value))}
                  className="h-10 w-full rounded-[4px] border border-border bg-background px-2 font-mono text-xs text-foreground focus:border-[#fcc100] focus:outline-none"
                />
              </label>

              <button
                type="submit"
                disabled={!selectedAddId}
                className="inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-[4px] bg-[#fcc100] px-4 text-xs font-bold text-black transition-colors hover:bg-[#ffd429] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Plus size={14} aria-hidden="true" />
                <span>Thêm</span>
              </button>
            </form>
          </section>
        )}

        {/* 3. 7-DAY TIMELINE STRIP + SINGLE FOCUSED DAY CARD (Fitbod + MuscleWiki + Hevy) */}
        <section aria-label="Lịch tập 7 ngày theo thời gian thực" className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold tracking-tight text-foreground">
                Lịch tập trong tuần
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Chọn một ngày bên dưới để xem chi tiết buổi tập. Bấm &ldquo;Tùy chỉnh buổi này&rdquo; nếu muốn sửa bài.
              </p>
            </div>
            <Link
              href="/app/tien-do"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#9c7200] no-underline hover:underline dark:text-[#fcc100]"
            >
              <span>Xem biểu đồ tiến độ &amp; PR</span>
              <ArrowUpRight size={13} aria-hidden="true" />
            </Link>
          </div>

          {/* 7-day horizontal selector rotated from Today */}
          <div
            role="tablist"
            aria-label="Chọn ngày trong tuần"
            className="grid grid-cols-7 gap-1.5 overflow-x-auto pb-1"
          >
            {orderedDays.map(({ day, dayIdx, offset }) => {
              const isToday = offset === 0;
              const isTomorrow = offset === 1;
              const isRest = day.isRest || day.exercises.length === 0;
              const isFocused = focusedDayIdx === dayIdx;
              const doneWeek = !isRest && day.exercises.some(e => recentExerciseIds.has(e.exerciseId) || e.done);
              return (
                <button
                  key={`${template.id}-pill-${day.shortLabel}`}
                  type="button"
                  role="tab"
                  aria-selected={isFocused}
                  onClick={() => {
                    setFocusedDayIdx(dayIdx);
                    setEditingDayIdx(null);
                    setSwapTarget(null);
                    setEditTarget(null);
                  }}
                  className={cn(
                    'flex min-w-[82px] cursor-pointer flex-col items-center gap-1.5 rounded-[6px] border px-2 py-2.5 text-center transition-colors',
                    isFocused
                      ? 'border-[#fcc100] bg-[#fcc100]/12 text-foreground'
                      : 'border-border bg-card text-muted-foreground hover:border-foreground/30 hover:text-foreground',
                  )}
                >
                  <div className="flex items-center gap-1.5">
                    {/* MuscleWiki-style dot indicator: solid = workout, hollow = rest, green = done */}
                    <span
                      aria-hidden="true"
                      className={cn(
                        'inline-block h-2.5 w-2.5 rounded-full',
                        doneWeek
                          ? 'bg-emerald-500'
                          : isRest
                            ? 'border border-dashed border-muted-foreground/60 bg-transparent'
                            : isFocused
                              ? 'bg-[#fcc100]'
                              : 'bg-foreground/70',
                      )}
                    />
                    <span className="font-mono text-[11px] font-bold uppercase">
                      {isToday ? 'Hôm nay' : isTomorrow ? 'Ngày mai' : day.shortLabel}
                    </span>
                  </div>
                  <span className="line-clamp-1 font-mono text-[10px]">
                    {isToday || isTomorrow ? `${day.shortLabel} · ` : ''}
                    {isRest ? 'Nghỉ' : `${day.exercises.length} bài`}
                  </span>
                </button>
              );
            })}
          </div>

          {(() => {
            const focusedEntry = orderedDays.find(o => o.dayIdx === focusedDayIdx) ?? orderedDays[0];
            if (!focusedEntry) return null;
            const { day, dayIdx, offset } = focusedEntry;
            const isToday = offset === 0;
            const isTomorrow = offset === 1;
            const isRestDay = day.isRest || day.exercises.length === 0;

            if (isRestDay) {
              return (
                <div className="rounded-[6px] border border-emerald-500/40 bg-emerald-500/5 p-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {isToday && (
                          <span className="rounded bg-[#fcc100] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-black">
                            HÔM NAY
                          </span>
                        )}
                        {isTomorrow && (
                          <span className="rounded bg-muted px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-foreground">
                            NGÀY MAI
                          </span>
                        )}
                        <span className="font-mono text-xs font-bold uppercase text-emerald-700 dark:text-emerald-400">
                          {day.fullLabel}
                        </span>
                      </div>
                      <h3 className="text-lg font-bold text-foreground">
                        {day.title || 'Ngày nghỉ phục hồi'}
                      </h3>
                      <p className="max-w-xl text-sm leading-relaxed text-muted-foreground">
                        {isToday
                          ? 'Hôm nay lịch của bạn là nghỉ phục hồi cơ bắp. Bạn có thể tập giãn cơ nhẹ hoặc tập sớm buổi kế tiếp nếu muốn.'
                          : 'Ngày nghỉ phục hồi giúp cơ bắp tái tạo và phát triển tốt hơn trước buổi tập tiếp theo.'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {isToday && nextWorkoutEntry && (
                        <button
                          type="button"
                          onClick={() => setActiveDayIdx(nextWorkoutEntry.dayIdx)}
                          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[4px] bg-[#fcc100] px-4 text-xs font-bold text-black hover:bg-[#ffd429]"
                        >
                          <Play size={13} fill="currentColor" />
                          <span>Tập sớm buổi {nextWorkoutEntry.day.fullLabel}</span>
                        </button>
                      )}
                      <Link
                        href="/bai-tap?workoutType=STRETCHING"
                        className="inline-flex h-9 items-center gap-1.5 rounded-[4px] border border-border bg-card px-3.5 text-xs font-semibold text-foreground no-underline hover:bg-muted"
                      >
                        <span>Xem bài giãn cơ</span>
                        <ArrowUpRight size={13} />
                      </Link>
                      {template.id === CUSTOM_TAB_ID && (
                        <button
                          type="button"
                          onClick={() => setSelectedDay(dayIdx)}
                          className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-[4px] border border-[#fcc100]/60 bg-background px-3 text-xs font-semibold text-[#9c7200] hover:bg-[#fcc100]/10 dark:text-[#fcc100]"
                        >
                          <Plus size={13} />
                          <span>Chọn ngày này để thêm bài</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            }

            const doneThisWeek = day.exercises.some(e => recentExerciseIds.has(e.exerciseId) || e.done);
            const feedback = dayFeedback[dayIdx];
            const isEditMode = editingDayIdx === dayIdx || template.id === CUSTOM_TAB_ID;

            return (
              <div
                className={cn(
                  'overflow-hidden rounded-[6px] border bg-card',
                  isToday ? 'border-[#fcc100]' : 'border-border',
                )}
              >
                {/* Focused Day Header */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-muted/30 px-5 py-4">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {isToday && (
                        <span className="rounded bg-[#fcc100] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-black">
                          HÔM NAY
                        </span>
                      )}
                      {isTomorrow && (
                        <span className="rounded bg-muted px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-foreground">
                          NGÀY MAI
                        </span>
                      )}
                      <span className="font-mono text-xs font-bold uppercase text-[#9c7200] dark:text-[#fcc100]">
                        {day.fullLabel}
                      </span>
                      <span className="font-mono text-xs text-muted-foreground">
                        · {day.exercises.length} bài · ~{day.durationMin} phút
                      </span>
                      {doneThisWeek && (
                        <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                          <Check size={10} strokeWidth={3} />
                          Đã tập tuần này
                        </span>
                      )}
                    </div>
                    {isEditMode && template.id === CUSTOM_TAB_ID ? (
                      <input
                        type="text"
                        aria-label={`Tên buổi tập ${day.fullLabel}`}
                        value={day.title}
                        onChange={e =>
                          updateDay(dayIdx, d => ({ ...d, title: e.target.value.slice(0, 80) }))
                        }
                        className="mt-1 h-8 w-full max-w-md rounded-[4px] border border-border bg-background px-2.5 text-sm font-bold text-foreground focus:border-[#fcc100] focus:outline-none"
                      />
                    ) : (
                      <h3 className="text-base font-bold text-foreground sm:text-lg">
                        {day.title}
                      </h3>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {isEditMode && (
                      <select
                        aria-label={`Đổi ngày cho ${day.title}`}
                        value={dayIdx}
                        onChange={e => moveDayTo(dayIdx, Number(e.target.value))}
                        title="Đổi sang ngày khác trong tuần"
                        className="h-8 rounded-[4px] border border-border bg-background px-2.5 font-mono text-xs font-semibold text-muted-foreground hover:text-foreground"
                      >
                        {DEFAULT_WEEK_SHELL.map((d, idx) => (
                          <option key={d.shortLabel} value={idx}>
                            Dời → {d.shortLabel}
                          </option>
                        ))}
                      </select>
                    )}

                    {template.id !== CUSTOM_TAB_ID && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingDayIdx(editingDayIdx === dayIdx ? null : dayIdx);
                          setSwapTarget(null);
                          setEditTarget(null);
                        }}
                        className={cn(
                          'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[4px] border px-3 text-xs font-semibold transition-colors',
                          isEditMode
                            ? 'border-[#fcc100] bg-[#fcc100]/15 text-[#9c7200] dark:text-[#fcc100]'
                            : 'border-border bg-background text-muted-foreground hover:text-foreground',
                        )}
                      >
                        <SlidersHorizontal size={13} />
                        <span>{isEditMode ? 'Xong chỉnh sửa' : 'Tùy chỉnh buổi này'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Clean Exercise List (MuscleWiki-style in View Mode; Hevy-style actions in Edit Mode) */}
                <ul className="divide-y divide-border/70">
                  {day.exercises.map((item, exIdx) => {
                    const prev = historyMap[item.exerciseId];
                    const isSwapping = swapTarget?.dayIdx === dayIdx && swapTarget.exId === item.id;
                    const isEditing = editTarget?.dayIdx === dayIdx && editTarget.exId === item.id;
                    return (
                      <li key={item.id ?? `${dayIdx}-${exIdx}`} className="px-5 py-3.5 text-sm">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted font-mono text-xs font-bold text-foreground">
                              {exIdx + 1}
                            </span>
                            <div className="min-w-0">
                              <Link
                                href={'/bai-tap/' + item.slug}
                                className="inline-flex items-center gap-1 font-semibold text-foreground no-underline hover:text-[#9c7200] dark:hover:text-[#fcc100]"
                              >
                                <span className="truncate">{item.nameVi}</span>
                                <ChevronRight size={14} className="shrink-0 text-muted-foreground" />
                              </Link>
                              {prev && (
                                <span className="block font-mono text-[11px] text-muted-foreground">
                                  Buổi trước:{' '}
                                  {prev.lastDurationSeconds
                                    ? `${prev.lastDurationSeconds}s`
                                    : `${prev.lastWeightKg ?? 0}kg × ${prev.lastReps ?? 0}`}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-3">
                            <div className="text-right">
                              <span className="block font-mono text-xs font-bold tabular-nums text-foreground">
                                {formatPrescription(item)}
                              </span>
                              <span className="block font-mono text-[11px] tabular-nums text-muted-foreground">
                                Nghỉ {item.restSeconds}s
                              </span>
                            </div>

                            {isEditMode && (
                              <div className="flex items-center gap-1 border-l border-border pl-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSwapTarget(null);
                                    setEditTarget(isEditing ? null : { dayIdx, exId: item.id! });
                                  }}
                                  title="Chỉnh số hiệp, rep, tạ, nghỉ"
                                  aria-label={`Chỉnh thông số ${item.nameVi}`}
                                  className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
                                >
                                  <Pencil size={13} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditTarget(null);
                                    setSwapTarget(
                                      isSwapping
                                        ? null
                                        : { dayIdx, exId: item.id!, currentExerciseId: item.exerciseId },
                                    );
                                  }}
                                  title="Thay bài tập tương đương"
                                  aria-label={`Thay thế ${item.nameVi}`}
                                  className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
                                >
                                  <ArrowLeftRight size={13} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => removeExerciseOnDay(dayIdx, item.id!)}
                                  aria-label={`Xoá ${item.nameVi}`}
                                  className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                                >
                                  <X size={14} />
                                </button>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* INLINE PARAMS EDITOR */}
                        {isEditMode && isEditing && (
                          <div className="mt-3 grid grid-cols-2 gap-2 rounded-[4px] border border-border bg-muted/40 p-3 sm:grid-cols-5">
                            <label className="text-[10px] font-semibold text-muted-foreground">
                              Hiệp
                              <input
                                type="number"
                                min={1}
                                max={20}
                                value={item.sets}
                                onChange={e =>
                                  updateDay(dayIdx, d => ({
                                    ...d,
                                    exercises: d.exercises.map(ex =>
                                      ex.id === item.id ? { ...ex, sets: Math.max(1, Math.min(20, Number(e.target.value) || 1)) } : ex,
                                    ),
                                  }))
                                }
                                className="mt-0.5 h-8 w-full rounded border border-border bg-background px-2 font-mono text-xs text-foreground"
                              />
                            </label>
                            <label className="text-[10px] font-semibold text-muted-foreground">
                              {item.targetDurationSeconds ? 'Giây' : 'Số lần'}
                              <input
                                type="number"
                                min={1}
                                max={600}
                                value={item.targetDurationSeconds ?? item.targetReps ?? 10}
                                onChange={e =>
                                  updateDay(dayIdx, d => ({
                                    ...d,
                                    exercises: d.exercises.map(ex => {
                                      if (ex.id !== item.id) return ex;
                                      const val = Math.max(1, Math.min(600, Number(e.target.value) || 1));
                                      return ex.targetDurationSeconds
                                        ? { ...ex, targetDurationSeconds: val }
                                        : { ...ex, targetReps: val };
                                    }),
                                  }))
                                }
                                className="mt-0.5 h-8 w-full rounded border border-border bg-background px-2 font-mono text-xs text-foreground"
                              />
                            </label>
                            <label className="text-[10px] font-semibold text-muted-foreground">
                              Tạ (kg)
                              <input
                                type="number"
                                min={0}
                                max={500}
                                step="0.5"
                                value={item.targetWeightKg ?? 0}
                                onChange={e =>
                                  updateDay(dayIdx, d => ({
                                    ...d,
                                    exercises: d.exercises.map(ex => {
                                      if (ex.id !== item.id) return ex;
                                      const w = Math.max(0, Number(e.target.value) || 0);
                                      return { ...ex, targetWeightKg: w > 0 ? w : undefined };
                                    }),
                                  }))
                                }
                                className="mt-0.5 h-8 w-full rounded border border-border bg-background px-2 font-mono text-xs text-foreground"
                              />
                            </label>
                            <label className="text-[10px] font-semibold text-muted-foreground">
                              Nghỉ (s)
                              <input
                                type="number"
                                min={0}
                                max={600}
                                value={item.restSeconds}
                                onChange={e =>
                                  updateDay(dayIdx, d => ({
                                    ...d,
                                    exercises: d.exercises.map(ex =>
                                      ex.id === item.id ? { ...ex, restSeconds: Math.max(0, Math.min(600, Number(e.target.value) || 0)) } : ex,
                                    ),
                                  }))
                                }
                                className="mt-0.5 h-8 w-full rounded border border-border bg-background px-2 font-mono text-xs text-foreground"
                              />
                            </label>
                            <div className="flex items-end">
                              <button
                                type="button"
                                onClick={() => setEditTarget(null)}
                                className="h-8 w-full cursor-pointer rounded bg-[#fcc100] text-xs font-bold text-black hover:bg-[#ffd429]"
                              >
                                Xong
                              </button>
                            </div>
                          </div>
                        )}

                        {/* INLINE SWAP EXERCISE PICKER */}
                        {isEditMode && isSwapping && (
                          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-[4px] border border-[#fcc100]/50 bg-[#fcc100]/5 p-2.5">
                            <span className="text-xs font-semibold text-foreground">
                              Đổi sang bài tương đương:
                            </span>
                            <select
                              defaultValue=""
                              onChange={e => {
                                const chosen = catalogExercises.find(x => x.id === e.target.value);
                                if (chosen) swapExerciseInDay(dayIdx, item.id!, chosen);
                              }}
                              className="h-8 flex-1 rounded-[4px] border border-border bg-background px-2 text-xs text-foreground"
                            >
                              <option value="" disabled>
                                -- Chọn bài thay thế --
                              </option>
                              {swapCandidatesFor(item.exerciseId).map(cand => (
                                <option key={cand.id} value={cand.id}>
                                  {cand.nameVi}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => setSwapTarget(null)}
                              className="text-xs text-muted-foreground hover:text-foreground"
                            >
                              Hủy
                            </button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>

                {/* Primary Workout Action Footer */}
                <div className="border-t border-border bg-muted/20 px-5 py-4">
                  <button
                    type="button"
                    onClick={() => setActiveDayIdx(dayIdx)}
                    className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-[4px] bg-[#fcc100] px-5 text-sm font-bold text-black transition-colors hover:bg-[#ffd429]"
                  >
                    <Play size={15} fill="currentColor" />
                    <span>Bắt đầu tập buổi này</span>
                  </button>

                  {feedback && (
                    <p
                      role="status"
                      className={cn(
                        'mt-2.5 flex flex-wrap items-center gap-2 text-xs font-medium',
                        feedback.type === 'success'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-destructive',
                      )}
                    >
                      <span>{feedback.text}</span>
                      {feedback.href && (
                        <Link href={feedback.href} className="font-bold underline">
                          {feedback.linkLabel ?? 'Mở ngay'} →
                        </Link>
                      )}
                    </p>
                  )}
                </div>
              </div>
            );
          })()}
        </section>
      </div>
        </>
      )}
    </div>
  );
}
