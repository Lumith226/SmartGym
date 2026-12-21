'use client';

import dynamic from 'next/dynamic';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Archive, CalendarCheck, CalendarPlus, CalendarX, Copy, Loader2, Pencil, Play, Plus, RotateCcw, Save, X } from 'lucide-react';
import type { ExerciseCard } from '../../app/catalog';
import { useUnsaved } from '../../app/workout/shared';
import { addDays, localInstant } from '../../app/workout/time';
import { cn } from '../../lib/utils';
import { CopyDialog } from './copy-dialog';
import { defaultCopyName } from './schedule-utils';
import { ApplyDialog } from './apply-dialog';
import { confirmDialog } from '../ui/confirm-dialog';
import { ExercisePicker } from './exercise-picker';
import { ProgramHeader } from './program-header';
import { TemplateView } from './template-view';
import { apiJson, newIdempotencyKey, programDays, programError, programsApi, type ProgramDraft, type WorkoutProgram } from './programs-api';
import { averageMinutes, emptyWeek, imageOf, sessionMedia, isRest, mainMuscles, shortDate, templateDays, todayContext, type PlannerDay, type ProgramTemplateDto } from './schedule-utils';
import { useProgramEditor, type ExerciseDefaults } from './use-program-editor';
import { useTrainingHistory } from './use-training-history';
import { Badge, Button, ButtonLink, FIELD, Notice, PAGE } from '../ui/page-kit';
import { WeekView } from './week-view';
import { toast } from '../../lib/toast';

const ActiveWorkoutSession = dynamic(() => import('../active-workout-session').then(mod => mod.ActiveWorkoutSession), {
  ssr: false,
  loading: () => (
    <div role="status" className="fixed inset-0 z-50 grid place-items-center bg-background/95 text-sm text-muted-foreground">Đang mở buổi tập…</div>
  ),
});

export type WorkspaceMode =
  | { kind: 'template'; template: ProgramTemplateDto }
  | { kind: 'new'; addExerciseId?: string }
  | { kind: 'program'; programId: string; created?: boolean; addExerciseId?: string };

// Drafts the old planner kept in this browser (before programs were saved on the server).
const LEGACY_DRAFTS = 'smartgym_planner_draft_v3';
const LEGACY_META = 'smartgym_planner_custom_meta_v1';
const LEGACY_CUSTOM = '__custom_plan__';

const WEEK_OPTIONS = [1, 2, 3, 4, 6, 8, 10, 12, 16];
const matchesTemplate = (p: WorkoutProgram, t: ProgramTemplateDto) => p.sourceTemplateId === t.id || (!p.sourceTemplateId && p.name === t.title);

/**
 * One page for every weekly program: a Catalog template (read-only preview), a new plan (not
 * saved yet) and a saved plan (edit, apply to the calendar, archive). They share the header, the
 * week view and the exercise picker.
 */
export function ProgramWorkspace({ mode, templates, catalogExercises, poseLinks = {}, muscleLabels = {}, userTimeZone = 'Asia/Ho_Chi_Minh', ownerId }: {
  ownerId: string;
  mode: WorkspaceMode;
  templates: ProgramTemplateDto[];
  catalogExercises: ExerciseCard[];
  poseLinks?: Record<string, string>;
  muscleLabels?: Record<string, string>;
  userTimeZone?: string;
}) {
  const router = useRouter();
  const byId = React.useMemo(() => new Map(catalogExercises.map(e => [e.id, e])), [catalogExercises]);
  const { todayIso, todayDayIndex } = React.useMemo(() => todayContext(userTimeZone), [userTimeZone]);
  const history = useTrainingHistory();
  const editor = useProgramEditor(mode.kind === 'template'
    ? { name: mode.template.title, durationWeeks: mode.template.durationWeeks || 4, days: templateDays(mode.template.schedule) }
    : { name: 'Kế hoạch của tôi', durationWeeks: 4, days: emptyWeek() });
  const { state } = editor;

  const [program, setProgram] = React.useState<WorkoutProgram | null>(null);
  const [load, setLoad] = React.useState<'loading' | 'ready' | 'missing' | 'error'>(mode.kind === 'program' ? 'loading' : 'ready');
  const [copyOpen, setCopyOpen] = React.useState(false);
  const [copyName, setCopyName] = React.useState('');
  const [copyWeeks, setCopyWeeks] = React.useState(4);
  const [takenNames, setTakenNames] = React.useState<string[]>([]);
  const [mine, setMine] = React.useState<WorkoutProgram | null>(null);
  const [focused, setFocused] = React.useState(todayDayIndex);
  const [defaults, setDefaults] = React.useState<ExerciseDefaults>({ sets: 3, mode: 'reps', target: 12, rest: 60 });
  const [activeDay, setActiveDay] = React.useState<number | null>(null);
  const [sessionOccurrence, setSessionOccurrence] = React.useState<string | undefined>();
  const [feedback, setFeedback] = React.useState<{ text: string; href?: string; linkLabel?: string } | null>(null);
  const [message, setMessage] = React.useState<{ tone: 'success' | 'error' | 'info'; text: string } | null>(
    mode.kind === 'program' && mode.created ? { tone: 'success', text: 'Đã lưu bản riêng của kế hoạch vào “Kế hoạch của tôi”. Sửa bài nếu muốn, rồi bấm “Áp dụng vào lịch” để xếp các buổi vào Lịch tập.' } : null);
  const [busy, setBusy] = React.useState<'save' | 'use' | 'unapply' | 'archive' | 'restore' | null>(null);
  React.useEffect(() => { if (message?.tone === 'success') toast.success(message.text); }, [message]);
  const [doneAhead, setDoneAhead] = React.useState<Set<number>>(() => new Set());
  // This week's sessions from the calendar: which weekdays are completed and how many are planned.
  const [weekStats, setWeekStats] = React.useState<{ completed: Set<number>; planned: number }>({ completed: new Set(), planned: 0 });
  const [applyOpen, setApplyOpen] = React.useState(false);
  // A saved plan opens as a read-only page; arriving with an exercise to add opens the editor.
  const [editing, setEditing] = React.useState(mode.kind === 'program' && Boolean(mode.addExerciseId));
  const addId = mode.kind === 'new' || mode.kind === 'program' ? mode.addExerciseId : undefined;
  const [quickAdd, setQuickAdd] = React.useState<ExerciseCard | null>(addId ? byId.get(addId) ?? null : null);
  // "Thêm vào kế hoạch tập" from an exercise page: the user may rather add it to a plan they already have.
  const [ownPlans, setOwnPlans] = React.useState<WorkoutProgram[]>([]);
  React.useEffect(() => {
    if (mode.kind !== 'new' || !addId) return;
    void programsApi.list('ACTIVE').then(res => setOwnPlans(res.ok ? res.data?.items ?? [] : []));
  }, [mode.kind, addId]);
  const [imported, setImported] = React.useState(false);
  const createKey = React.useRef<{ body: string; key: string } | null>(null);

  // The plan being worked on: the open program, or the user's copy of the template being previewed.
  const live = program ?? (mode.kind === 'template' ? mine : null);
  const programId = mode.kind === 'program' ? mode.programId : null;
  const reload = React.useCallback(async () => {
    if (!programId) return;
    const res = await programsApi.get(programId);
    if (res.ok && res.data) { setProgram(res.data); editor.reset({ name: res.data.name, durationWeeks: res.data.durationWeeks, days: programDays(res.data, byId) }); setLoad('ready'); }
    else setLoad(res.status === 404 ? 'missing' : 'error');
  }, [programId, byId, editor.reset]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => { void reload(); }, [reload]);

  // A template the user already copied opens their own plan instead of copying it again.
  const template = mode.kind === 'template' ? mode.template : null;
  React.useEffect(() => {
    if (!template) return;
    void programsApi.list().then(res => setMine(res.ok ? res.data?.items.find(p => matchesTemplate(p, template)) ?? null : null));
  }, [template]);

  // The old planner's own-plan draft (kept in this browser) moves into the new plan once.
  React.useEffect(() => {
    if (mode.kind !== 'new') return;
    let drafts: any, meta: any;
    try {
      drafts = JSON.parse(window.localStorage.getItem(LEGACY_DRAFTS) ?? 'null');
      meta = JSON.parse(window.localStorage.getItem(LEGACY_META) ?? 'null');
    } catch { return; }
    const days = drafts?.[LEGACY_CUSTOM] ? templateDays(drafts[LEGACY_CUSTOM]) : null;
    if (!days?.some(d => !isRest(d))) return;
    const name = typeof meta?.name === 'string' && meta.name.trim() ? meta.name.trim().slice(0, 60) : 'Kế hoạch của tôi';
    let cancelled = false;
    // A draft the old planner already saved became a program (migration 007): do not offer it twice.
    void Promise.all([programsApi.list('ACTIVE'), programsApi.list('ARCHIVED')]).then(([active, archived]) => {
      if (cancelled) return;
      if (!active.ok || !archived.ok) return;
      const saved = [...(active.data?.items ?? []), ...(archived.data?.items ?? [])].some(p => p.name.trim() === name);
      if (saved) { forgetLegacyDraft(); return; }
      editor.load({ name, durationWeeks: Number.isInteger(meta?.weeks) ? meta.weeks : 4, days });
      setImported(true);
    });
    return () => { cancelled = true; };
  }, [mode.kind]); // eslint-disable-line react-hooks/exhaustive-deps
  const forgetLegacyDraft = () => { try { window.localStorage.removeItem(LEGACY_DRAFTS); window.localStorage.removeItem(LEGACY_META); } catch {} };

  /**
   * A session of a saved plan belongs to today's still-open occurrence of the same plan: the log
   * then counts as "Theo lịch" and the occurrence is completed.
   */
  const startSession = async (dayIndex: number) => {
    setSessionOccurrence(undefined);
    const weekday = state.days[dayIndex]?.weekday;
    const planId = live?.days.find(d => d.weekday === weekday)?.planId;
    if (planId && !editor.dirty) {
      try {
        const from = localInstant(todayIso + 'T00:00', userTimeZone).toString();
        const to = localInstant(addDays(todayIso, 14) + 'T00:00', userTimeZone).toString();
        const range = new URLSearchParams({ from, to, limit: '100' }).toString();
        const [occurrences, logs] = await Promise.all([
          apiJson<{ items: { id: string; planId: string; status: string; startAt: string }[] }>('/api/v1/workout-occurrences?' + range),
          apiJson<{ items: { occurrenceId?: string }[] }>('/api/v1/progress/logs?' + range),
        ]);
        const logged = new Set((logs.data?.items ?? []).map(l => l.occurrenceId));
        const open = (occurrences.data?.items ?? [])
          .filter(o => o.planId === planId && o.status === 'SCHEDULED' && !logged.has(o.id) && new Intl.DateTimeFormat('en-CA', { timeZone: userTimeZone }).format(new Date(o.startAt)) === todayIso)
          .sort((a, b) => a.startAt.localeCompare(b.startAt));
        // The occurrence page owns the running session, so a reload comes back to it.
        if (logs.ok && open[0]) { router.push(`/app/lich/buoi/${open[0].id}?tap=1`); return; }
      } catch { /* A session without an occurrence is still saved to the log. */ }
    }
    setActiveDay(dayIndex);
  };

  // Days whose session in the coming week is already logged (also ahead of its day), skipped or cancelled:
  // "the next session" is the first one still to do.
  React.useEffect(() => {
    if (!live?.schedule) { setDoneAhead(new Set()); setWeekStats({ completed: new Set(), planned: 0 }); return; }
    const weekdayOf = new Map(live.days.map(d => [d.planId, d.weekday]));
    const monday = addDays(todayIso, -todayDayIndex);
    const from = localInstant(monday + 'T00:00', userTimeZone).toString();
    const to = localInstant(addDays(monday, 7) + 'T00:00', userTimeZone).toString();
    let cancelled = false;
    void apiJson<{ items: { planId: string; status: string; startAt: string; session?: { status?: string } | null }[] }>(
      '/api/v1/workout-occurrences?' + new URLSearchParams({ from, to, limit: '100' }).toString()).then(res => {
      if (cancelled || !res.ok) return;
      const completed = new Set<number>();
      let planned = 0;
      for (const o of res.data?.items ?? []) {
        const weekday = weekdayOf.get(o.planId);
        if (!weekday || o.status === 'CANCELED') continue;
        planned++;
        if (['COMPLETED', 'PARTIALLY_COMPLETED'].includes(o.session?.status ?? '')) completed.add(weekday - 1);
      }
      setWeekStats({ completed, planned });
      const done = new Set<number>();
      const todayStart = localInstant(todayIso + 'T00:00', userTimeZone).toString();
      for (const o of res.data?.items ?? []) {
        const weekday = weekdayOf.get(o.planId);
        if (Date.parse(o.startAt) < Date.parse(todayStart)) continue;
        if (weekday && (o.status !== 'SCHEDULED' || ['COMPLETED', 'PARTIALLY_COMPLETED', 'SKIPPED'].includes(o.session?.status ?? ''))) done.add(weekday - 1);
      }
      setDoneAhead(done);
    });
    return () => { cancelled = true; };
  }, [live, todayIso, userTimeZone]);

  const editable = mode.kind === 'new' || (mode.kind === 'program' && program?.status === 'ACTIVE' && editing);
  useUnsaved(editable && editor.dirty);
  const days = state.days;
  const training = days.filter(d => !isRest(d));
  const applied = Boolean(live?.schedule);
  const finished = Boolean(program?.endedOn) && !applied;
  const order = days.map((_, i) => (todayDayIndex + i) % 7);
  // Training follows the calendar: only today's session, and only once the program is in the calendar.
  const todayDay = days[todayDayIndex];
  const startDay = applied && live?.status === 'ACTIVE' && todayDay && !isRest(todayDay) && !doneAhead.has(todayDay.dayIndex) && !editor.dirty ? todayDay : undefined;
  const draft = (): ProgramDraft => ({ name: state.name, durationWeeks: state.durationWeeks, days,
    sourceTemplateId: template?.id ?? program?.sourceTemplateId });

  function focus(i: number) { setFocused(i); setFeedback(null); }

  async function save() {
    if (busy) return;
    setBusy('save'); setMessage(null);
    if (mode.kind === 'new') {
      const body = JSON.stringify(draft());
      if (createKey.current?.body !== body) createKey.current = { body, key: newIdempotencyKey('program') };
      const res = await programsApi.create(draft(), createKey.current.key);
      if (res.ok && res.data) {
        forgetLegacyDraft();
        editor.reset(state);
        router.replace(`/ke-hoach-tap/cua-toi/${res.data.id}?moi=1`);
        return;
      }
      setMessage({ tone: 'error', text: programError(res) });
    } else if (program) {
      const res = await programsApi.replace(program, draft());
      if (res.ok && res.data) {
        setProgram(res.data);
        editor.reset({ name: res.data.name, durationWeeks: res.data.durationWeeks, days: programDays(res.data, byId) });
        setMessage({ tone: 'success', text: res.data.schedule ? 'Đã lưu. Các buổi sắp tới trong lịch cũng được cập nhật.' : 'Đã lưu thay đổi.' });
      } else setMessage({ tone: 'error', text: programError(res) });
    }
    setBusy(null);
  }

  /** From a template: save a copy for the user and put it in the calendar, staying on this page. */
  async function startTemplate(startDate: string, startLocalTime: string) {
    if (!template || busy) return null;
    const running = await otherRunning();
    if (running) return running;
    setBusy('use'); setMessage(null);
    const created = await programsApi.create(draft(), newIdempotencyKey('program-' + template.id));
    if (!created.ok || !created.data) { setBusy(null); return programError(created); }
    const scheduled = await programsApi.apply(created.data.id, { timeZone: userTimeZone, startDate, startLocalTime });
    setMine(scheduled.ok && scheduled.data ? scheduled.data : created.data);
    setApplyOpen(false);
    setMessage(scheduled.ok
      ? { tone: 'success', text: `Đã lưu vào “Kế hoạch của tôi” và xếp ${training.length} buổi mỗi tuần vào Lịch tập lúc ${startLocalTime}. Đến đúng ngày, bấm “Tập hôm nay” để tập.` }
      : { tone: 'error', text: `Đã lưu vào “Kế hoạch của tôi” nhưng chưa xếp được lịch: ${programError(scheduled)} Bấm “Chỉnh sửa kế hoạch” để chọn lại ngày giờ.` });
    setBusy(null);
    return null;
  }

  async function otherRunning(): Promise<string | null> {
    const res = await programsApi.list('ACTIVE');
    const other = res.ok ? res.data?.items.find(p => p.schedule && p.id !== program?.id) : null;
    return other ? `Bạn đang dùng kế hoạch “${other.name}”. Hãy gỡ nó khỏi lịch trước khi áp dụng kế hoạch khác.` : null;
  }

  /** From a template: an independent copy with the template's original data, opened for editing. */
  async function copyTemplate() {
    if (!template || busy) return null;
    setBusy('use'); setMessage(null);
    const created = await programsApi.create({ name: copyName.trim(), durationWeeks: copyWeeks, days: templateDays(template.schedule) },
      newIdempotencyKey('program-copy-' + template.id));
    if (!created.ok || !created.data) { setBusy(null); return programError(created); }
    router.push(`/ke-hoach-tap/cua-toi/${created.data.id}?moi=1`);
    return null;
  }

  function openCopy() {
    void Promise.all([programsApi.list('ACTIVE'), programsApi.list('ARCHIVED')]).then(([a, b]) => {
      const names = [...(a.data?.items ?? []), ...(b.data?.items ?? [])].map(p => p.name);
      setTakenNames(names);
      setCopyName(defaultCopyName(template?.title ?? '', names));
      setCopyWeeks(template?.durationWeeks || 4);
      setCopyOpen(true);
    });
  }

  async function apply(startDate: string, startLocalTime: string) {
    if (!program) return 'Kế hoạch chưa được lưu.';
    const running = await otherRunning();
    if (running) return running;
    const res = await programsApi.apply(program.id, { timeZone: userTimeZone, startDate, startLocalTime });
    if (!res.ok || !res.data) return programError(res);
    setProgram(res.data);
    setApplyOpen(false);
    const end = res.data.schedule?.endDate;
    const goal = history.goal;
    const mismatch = goal && ((goal.activityFactor <= 1.25 && training.length >= 4) || (goal.activityFactor >= 1.7 && training.length <= 3));
    setMessage({ tone: 'success', text: `Đã xếp ${training.length} buổi mỗi tuần vào lịch lúc ${startLocalTime}${end ? `, đến ${shortDate(end)}` : ''}.`
      + (mismatch ? ' Số buổi khác với mức vận động bạn khai ở Công cụ: hãy cập nhật TDEE để ăn đủ năng lượng.' : '') });
    return null;
  }

  async function unapply() {
    if (!program || busy) return;
    const ok = await confirmDialog({
      title: 'Gỡ kế hoạch khỏi lịch?',
      description: 'Các buổi sắp tới sẽ bị hủy; buổi đã tập vẫn được giữ trong kết quả tập.',
      confirmLabel: 'Gỡ khỏi lịch',
      cancelLabel: 'Hủy',
      variant: 'destructive',
    });
    if (!ok) return;
    setBusy('unapply'); setMessage(null);
    const res = await programsApi.unapply(program.id);
    if (res.ok && res.data) { setProgram(res.data); setMessage({ tone: 'success', text: 'Đã gỡ kế hoạch khỏi lịch.' }); }
    else setMessage({ tone: 'error', text: programError(res) });
    setBusy(null);
  }

  async function archive() {
    if (!program || busy) return;
    const ok = await confirmDialog({
      title: source ? `Gỡ “${program.name}”?` : `Lưu trữ “${program.name}”?`,
      description: source ? (applied
        ? 'Kế hoạch sẽ bị gỡ khỏi Kế hoạch của tôi và lịch tập; các buổi sắp tới bị hủy (kể cả buổi đang tập dở), buổi đã tập xong vẫn được giữ. Bạn có thể bắt đầu lại từ thư viện kế hoạch.'
        : 'Kế hoạch sẽ bị gỡ khỏi Kế hoạch của tôi. Bạn có thể bắt đầu lại từ thư viện kế hoạch.')
      : applied
        ? 'Kế hoạch sẽ được gỡ khỏi lịch (các buổi sắp tới và buổi đang tập dở bị hủy, buổi đã tập xong vẫn được giữ) rồi chuyển sang mục Đã lưu trữ. Bạn có thể khôi phục lại bất cứ lúc nào.'
        : 'Kế hoạch sẽ chuyển sang mục Đã lưu trữ. Bạn có thể khôi phục lại bất cứ lúc nào.',
      confirmLabel: source ? 'Gỡ kế hoạch' : 'Lưu trữ',
      cancelLabel: 'Hủy',
      variant: applied ? 'destructive' : undefined,
    });
    if (!ok) return;
    setBusy('archive'); setMessage(null);
    let target = program;
    if (applied) {
      const un = await programsApi.unapply(program.id);
      if (!un.ok || !un.data) { setMessage({ tone: 'error', text: programError(un) }); setBusy(null); return; }
      target = un.data; setProgram(un.data);
    }
    const res = await programsApi.archive(target);
    if (res.ok) { editor.reset(state); router.push('/ke-hoach-tap/cua-toi'); return; }
    setMessage({ tone: 'error', text: programError(res) });
    setBusy(null);
  }

  async function restore() {
    if (!program || busy) return;
    setBusy('restore'); setMessage(null);
    const res = await programsApi.restore(program);
    if (res.ok && res.data) {
      setProgram(res.data);
      editor.reset({ name: res.data.name, durationWeeks: res.data.durationWeeks, days: programDays(res.data, byId) });
      setMessage({ tone: 'success', text: 'Đã khôi phục kế hoạch. Bấm “Áp dụng vào lịch” khi muốn xếp lại các buổi vào Lịch tập.' });
    } else setMessage({ tone: 'error', text: programError(res) });
    setBusy(null);
  }

  function toggle(card: ExerciseCard, dayIndex = focused) {
    const day = days[dayIndex];
    const added = editor.toggleExercise(dayIndex, card, defaults);
    setFocused(dayIndex);
    setFeedback({ text: added ? `Đã thêm “${card.nameVi}” vào ${day.fullLabel}.` : `Đã bỏ “${card.nameVi}” khỏi ${day.fullLabel}.` });
  }

  if (load !== 'ready') {
    return (
      <div className={`${PAGE} py-16`}>
        {load === 'loading' ? (
          <p className="flex items-center justify-center gap-2 text-sm text-muted-foreground"><Loader2 size={16} className="animate-spin" /> Đang tải kế hoạch...</p>
        ) : (
          <Notice tone="error" className="mx-auto max-w-lg text-center">
            <p className="font-semibold">{load === 'missing' ? 'Không tìm thấy kế hoạch này.' : 'Chưa tải được kế hoạch. Thử lại sau ít phút.'}</p>
            <ButtonLink href="/ke-hoach-tap/cua-toi" className="mt-3 h-9 text-xs">Về kế hoạch của tôi</ButtonLink>
          </Notice>
        )}
      </div>
    );
  }

  const source = program?.sourceTemplateId ? templates.find(t => t.id === program.sourceTemplateId) : program ? templates.find(t => t.title === program.name) : null;
  const muscles = mainMuscles(training, byId, muscleLabels);
  const minutes = averageMinutes(days);
  const sessionsLabel = training.length ? `${training.length} buổi/tuần · ${state.durationWeeks} tuần` : 'Chưa có buổi tập';
  const stats = [
    ...(template ? [{ label: 'Dụng cụ', value: template.equipmentSummary || 'Phòng gym' }] : []),
    ...(muscles.length ? [{ label: 'Nhóm cơ chính', value: muscles.join(', ') }] : []),
    ...(minutes ? [{ label: 'Mỗi buổi', value: `khoảng ${minutes} phút` }] : []),
    ...(live?.schedule ? [{ label: 'Lịch', value: `${live.schedule.variedTimes?'Nhiều khung giờ':live.schedule.startLocalTime} · ${shortDate(live.schedule.startDate)}${live.schedule.endDate ? ` → ${shortDate(live.schedule.endDate)}` : ''}` }] : []),
  ];
  const back = mode.kind === 'template' ? { href: '/ke-hoach-tap', label: 'Thư viện kế hoạch' } : { href: '/ke-hoach-tap/cua-toi', label: 'Kế hoạch của tôi' };
  const nextDay = order.slice(1).map(i => days[i]).find(d => !isRest(d));
  const idleButton = applied && live?.status === 'ACTIVE' && !startDay && !editor.dirty && (
    <Button disabled>
      <CalendarCheck size={15} aria-hidden="true" />
      {todayDay && !isRest(todayDay) ? 'Hôm nay đã tập xong' : `Hôm nay nghỉ${nextDay ? ` · buổi tiếp theo ${nextDay.fullLabel}` : ''}`}
    </Button>
  );
  const startButton = startDay ? (
    <Button variant="primary" onClick={() => void startSession(startDay.dayIndex)}>
      <Play size={15} fill="currentColor" aria-hidden="true" />
      Tập hôm nay ({startDay.title.trim() || startDay.shortLabel})
    </Button>
  ) : idleButton || undefined;

  let actions: React.ReactNode;
  if (mode.kind === 'template') {
    const copyButton = <Button onClick={openCopy} disabled={Boolean(busy)}><Copy size={15} /> Tạo bản sao</Button>;
    actions = mine
      ? <>
          {startButton}
          {copyButton}
          <ButtonLink variant={startButton ? undefined : 'primary'} href={`/ke-hoach-tap/cua-toi/${mine.id}`}><Pencil size={15} /> Chỉnh sửa kế hoạch</ButtonLink>
        </>
      : <>
          <Button variant="primary" onClick={() => setApplyOpen(true)} disabled={!training.length || Boolean(busy)}>
            <CalendarPlus size={15} /> Lên lịch
          </Button>
          {copyButton}
        </>;
  } else if (mode.kind === 'program' && program) {
    actions = program.status === 'ARCHIVED' ? <>
      <Button variant="primary" onClick={restore} disabled={busy === 'restore'}>
        {busy === 'restore' ? <Loader2 size={15} className="animate-spin" /> : <RotateCcw size={15} />} Khôi phục kế hoạch
      </Button>
    </> : <>
      {startButton}
      {editing
        ? <Button onClick={() => setEditing(false)} disabled={editor.dirty} title={editor.dirty ? 'Lưu hoặc bỏ thay đổi trước' : undefined}>Xong</Button>
        : <Button onClick={() => { const first = order.find(i => days[i] && !isRest(days[i])); if (first !== undefined && !addId) setFocused(first); setEditing(true); }}><Pencil size={15} /> Sửa</Button>}
      {!applied
        && <Button variant="primary" onClick={() => setApplyOpen(true)} disabled={!training.length || editor.dirty}
            title={editor.dirty ? 'Lưu thay đổi trước khi áp dụng' : undefined}><CalendarPlus size={15} /> {finished ? 'Áp dụng lại vào lịch' : 'Áp dụng vào lịch'}</Button>}
      {<Button variant="ghost" onClick={archive} disabled={busy === 'archive'}>{source ? <CalendarX size={15} /> : <Archive size={15} />} {source ? (applied ? 'Gỡ khỏi lịch' : 'Gỡ kế hoạch') : 'Lưu trữ'}</Button>}
    </>;
  }

  const badges = <>
    {applied && live?.status === 'ACTIVE' && <Badge tone="solid"><span aria-hidden="true" className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500" /> Đang sử dụng</Badge>}
    {template && <Badge tone="accent">{template.level}</Badge>}
    {mode.kind !== 'new' && <Badge tone="success">{template ? 'Kế hoạch mẫu' : source ? 'Từ kế hoạch mẫu' : 'Tự thiết kế'}</Badge>}
    {mode.kind !== 'new' && <Badge>{sessionsLabel}</Badge>}
    {finished && program?.endedOn && <Badge tone="solid"><CalendarCheck size={12} aria-hidden="true" /> Đã hoàn thành kế hoạch · hết {shortDate(program.endedOn)}</Badge>}
    {applied && <Badge tone="solid"><CalendarCheck size={12} aria-hidden="true" /> Có lịch {Math.min(live?.schedule?.scheduleIds.length??0,training.length)}/{training.length} buổi{live?.schedule?.endDate ? ` · đến ${shortDate(live.schedule.endDate)}` : ''}</Badge>}
    {program?.status === 'ARCHIVED' && <Badge>Đã lưu trữ</Badge>}
  </>;

  const metaFields = editable && (
    <section aria-label="Thông tin kế hoạch" className="grid gap-3 bg-muted p-4 sm:grid-cols-[minmax(0,1fr)_12rem]">
      <label className="space-y-1">
        <span className="block text-[12px] font-semibold text-muted-foreground">Tên kế hoạch</span>
        <input type="text" maxLength={60} value={state.name} readOnly={Boolean(source)} title={source ? 'Kế hoạch mẫu không đổi tên được' : undefined} onChange={e => editor.setMeta({ name: e.target.value })} placeholder="Ví dụ: Giảm mỡ buổi tối" className={cn(FIELD, 'font-semibold', source && 'cursor-not-allowed opacity-60')} />
      </label>
      <label className="space-y-1">
        <span className="block text-[12px] font-semibold text-muted-foreground">Thời lượng</span>
<span className="flex items-center gap-2">
          <input type="number" inputMode="numeric" min={1} max={52} value={state.durationWeeks} data-no-spin
            onChange={e => editor.setMeta({ durationWeeks: Math.max(1, Math.min(52, Math.round(Number(e.target.value)) || 1)) })} className={FIELD} />
          <span className="text-sm text-muted-foreground">tuần</span>
        </span>
      </label>
    </section>
  );

  const week = (
    <WeekView days={days} todayDayIndex={todayDayIndex} focused={focused} onFocus={focus} editor={editable ? editor : undefined}
      byId={byId} poseLinks={poseLinks} catalogExercises={catalogExercises} historyMap={history.historyMap} completedDays={weekStats.completed}
      onStart={startDay ? day => void startSession(day) : undefined} feedback={feedback} doneAhead={doneAhead} emptyHint="Kế hoạch chưa có bài nào. Chọn ngày và thêm bài từ thư viện để bắt đầu." />
  );

  const notices = <>
        {message && (
          <Notice tone={message.tone} className="flex items-start justify-between gap-3">
            <span>{message.text}</span>
            <button type="button" aria-label="Đóng thông báo" onClick={() => setMessage(null)} className="cursor-pointer opacity-70 hover:opacity-100"><X size={15} /></button>
          </Notice>
        )}
        {imported && (
          <Notice tone="info" className="flex flex-wrap items-center justify-between gap-3">
            <span>Đã nạp kế hoạch tự tạo bạn soạn trước đây trên trình duyệt này. Lưu lại để dùng trên mọi thiết bị.</span>
            <Button variant="ghost" className="h-8 text-xs" onClick={() => { forgetLegacyDraft(); editor.reset({ name: 'Kế hoạch của tôi', durationWeeks: 4, days: emptyWeek() }); setImported(false); }}>
              <RotateCcw size={13} /> Bỏ bản nháp cũ
            </Button>
          </Notice>
        )}
        {program?.status === 'ARCHIVED' && <Notice tone="info">Kế hoạch này đã lưu trữ nên chỉ xem được. Bấm “Khôi phục kế hoạch” để sửa và xếp lịch lại; bạn vẫn có thể bắt đầu tập một buổi.</Notice>}
        {finished && editable && <Notice tone="success">Bạn đã chạy hết lịch của kế hoạch này. Bấm “Áp dụng lại vào lịch” để tập thêm một vòng, hoặc chỉnh bài trước khi áp dụng.</Notice>}
        {feedback && !editable && <p role="status" className="text-sm">{feedback.text} {feedback.href && <a href={feedback.href} className="font-semibold underline">{feedback.linkLabel}</a>}</p>}
  </>;

  return (
    <div className={cn('w-full', editable ? 'pb-32' : 'pb-20')}>
      {activeDay !== null && days[activeDay] && (
        <ActiveWorkoutSession templateTitle={state.name} dayLabel={days[activeDay].fullLabel} dayTitle={days[activeDay].title}
          exercises={days[activeDay].exercises} historyMap={history.historyMap} poseLinks={poseLinks} images={sessionMedia(catalogExercises)} occurrenceId={sessionOccurrence} ownerId={ownerId} storageKey={(live?.id??template?.id??'draft')+':'+days[activeDay].weekday}
          onClose={() => setActiveDay(null)}
          onSaved={logId => {
            setFeedback({ text: 'Đã hoàn thành và lưu vào Kết quả tập.', href: `/ket-qua-tap/${encodeURIComponent(logId)}`, linkLabel: 'Xem kết quả' });
            history.reload();
          }} />
      )}

      {template ? (
        <TemplateView muscleLabels={muscleLabels} template={template} days={days} weeks={state.durationWeeks} todayDayIndex={todayDayIndex} completedDays={weekStats.completed}
          byId={byId} poseLinks={poseLinks} historyMap={history.historyMap} running={applied && live?.status === 'ACTIVE'}
          schedule={stats.find(s => s.label === 'Lịch')?.value} progress={applied ? { done: weekStats.completed.size, total: weekStats.planned } : undefined} actions={actions}>
          {message && (
            <Notice tone={message.tone} className="mb-4 flex items-start justify-between gap-3">
              <span>{message.text}</span>
              <button type="button" aria-label="Đóng thông báo" onClick={() => setMessage(null)} className="cursor-pointer opacity-70 hover:opacity-100"><X size={15} /></button>
            </Notice>
          )}
          {feedback && <p role="status" className="mb-4 text-sm">{feedback.text} {feedback.href && <a href={feedback.href} className="font-semibold underline">{feedback.linkLabel}</a>}</p>}
        </TemplateView>
      ) : mode.kind === 'program' && !editable ? (
        <TemplateView muscleLabels={muscleLabels} back={back} days={days} weeks={state.durationWeeks} todayDayIndex={todayDayIndex} completedDays={weekStats.completed}
          template={{ title: state.name.trim() || 'Kế hoạch', focus: muscles.join(', '), level: source?.level, equipmentSummary: source?.equipmentSummary,
            subtitle: source ? <>Tạo từ kế hoạch mẫu <a href={`/ke-hoach-tap/${source.id}`} className="font-semibold text-primary-ink">{source.title}</a>.</> : 'Kế hoạch bạn tự thiết kế.' }}
          byId={byId} poseLinks={poseLinks} historyMap={history.historyMap} running={applied && live?.status === 'ACTIVE'}
          schedule={stats.find(s => s.label === 'Lịch')?.value} progress={applied ? { done: weekStats.completed.size, total: weekStats.planned } : undefined} actions={actions}>
          <div className="mt-4 space-y-3 empty:hidden">{notices}</div>
        </TemplateView>
      ) : <>
      <ProgramHeader back={back} badges={mode.kind === 'new' ? undefined : badges}
        title={mode.kind === 'new' ? 'Tạo kế hoạch tập' : state.name.trim() || 'Kế hoạch'}
        subtitle={source ? <>Tạo từ kế hoạch mẫu <a href={`/ke-hoach-tap/${source.id}`} className="font-semibold text-primary-ink dark:text-primary-ink">{source.title}</a>. </> : undefined}
        stats={stats} progress={applied ? { done: weekStats.completed.size, total: weekStats.planned } : undefined} actions={actions} />

      <div className="w-full space-y-6 px-2.5 pt-4">
        {notices}

        {quickAdd && editable && (
          <section aria-label="Thêm nhanh bài tập" className="rounded-lg border border-primary bg-primary/10 p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-foreground">Thêm &ldquo;{quickAdd.nameVi}&rdquo; vào ngày nào?</h2>
                <p className="text-xs text-muted-foreground">
                  Bấm một ngày để thêm với thông số mặc định; bấm lại để bỏ.{mode.kind === 'program' ? ' Nhớ bấm “Lưu” để giữ thay đổi.' : ''}
                </p>
              </div>
              <button type="button" onClick={() => setQuickAdd(null)} aria-label="Đóng" className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-muted"><X size={15} /></button>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {days.map(d => {
                const on = d.exercises.some(x => x.exerciseId === quickAdd.id);
                return (
                  <Button key={d.shortLabel} variant={on ? 'primary' : 'outline'} className="h-9 text-xs" aria-pressed={on} onClick={() => toggle(quickAdd, d.dayIndex)}>
                    <Plus size={12} /> {d.fullLabel}
                  </Button>
                );
              })}
            </div>
            {ownPlans.length > 0 && (
              <div className="mt-4 border-t border-primary/40 pt-3">
                <p className="text-xs font-semibold text-foreground">Hoặc thêm vào kế hoạch bạn đang có:</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {ownPlans.map(p => (
                    <ButtonLink key={p.id} href={`/ke-hoach-tap/cua-toi/${p.id}?add=${encodeURIComponent(quickAdd.id)}`} className="h-9 text-xs">{p.name}</ButtonLink>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {editable ? (
          <>
            {metaFields}
            <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-start">
              {week}
              <ExercisePicker days={days} focused={focused} exercises={catalogExercises} poseLinks={poseLinks} muscleLabels={muscleLabels}
                defaults={defaults} onDefaults={setDefaults} onToggle={card => toggle(card)} />
            </div>
          </>
        ) : week}
      </div>
      </>}

      {editable && (mode.kind === 'new' || editor.dirty) && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(0,0,0,0.08)] backdrop-blur">
          <div className={`${PAGE} flex flex-wrap items-center justify-between gap-3 py-3`}>
            <p className="text-sm text-muted-foreground">
              {mode.kind === 'new'
                ? training.length ? <>Kế hoạch <strong className="text-foreground">chưa được lưu</strong> · {sessionsLabel}</> : 'Thêm ít nhất một buổi tập để lưu kế hoạch.'
                : <><strong className="text-foreground">Có thay đổi chưa lưu</strong> · {sessionsLabel}</>}
            </p>
            <div className="flex gap-2">
              {mode.kind === 'program' && program && (
                <Button variant="ghost" disabled={busy === 'save'} onClick={() => editor.reset({ name: program.name, durationWeeks: program.durationWeeks, days: programDays(program, byId) })}>
                  Bỏ thay đổi
                </Button>
              )}
              <Button variant="primary" onClick={save} disabled={busy === 'save' || !training.length}>
                {busy === 'save' ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
                {mode.kind === 'new' ? 'Lưu kế hoạch' : 'Lưu thay đổi'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {template && (
        <CopyDialog open={copyOpen} onClose={() => setCopyOpen(false)} templateTitle={template.title} name={copyName} onNameChange={setCopyName}
          weeks={copyWeeks} onWeeksChange={setCopyWeeks} daysPerWeek={training.length} taken={takenNames} onCreate={copyTemplate} />
      )}
      {(program || (template && !mine)) && (
        <ApplyDialog open={applyOpen} onClose={() => setApplyOpen(false)} name={program?.name ?? state.name}
          weekdays={program ? program.days.map(day => day.weekday) : training.map(d => d.weekday)}
          weeks={program?.durationWeeks ?? state.durationWeeks} todayIso={todayIso} onApply={program ? apply : startTemplate}
          title={program ? undefined : 'Lên lịch'} submitLabel={program ? undefined : 'Áp dụng kế hoạch'}
          onWeeksChange={program ? undefined : w => editor.setMeta({ durationWeeks: w })}
          onNameChange={program ? undefined : n => editor.setMeta({ name: n })} />
      )}
    </div>
  );
}

export type { PlannerDay };
