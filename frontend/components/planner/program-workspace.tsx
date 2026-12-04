'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Archive, CalendarCheck, CalendarPlus, CalendarX, Copy, Loader2, Play, Plus, RotateCcw, Save, X } from 'lucide-react';
import type { ExerciseCard } from '../../app/catalog';
import { useUnsaved } from '../../app/workout/shared';
import { addDays, localInstant } from '../../app/workout/time';
import { cn } from '../../lib/utils';
import { ActiveWorkoutSession } from '../active-workout-session';
import { ApplyDialog } from './apply-dialog';
import { ExercisePicker } from './exercise-picker';
import { ProgramHeader } from './program-header';
import { apiJson, newIdempotencyKey, programDays, programError, programsApi, type ProgramDraft, type WorkoutProgram } from './programs-api';
import { averageMinutes, emptyWeek, isRest, mainMuscles, shortDate, templateDays, todayContext, type PlannerDay, type ProgramTemplateDto } from './schedule-utils';
import { useProgramEditor, type ExerciseDefaults } from './use-program-editor';
import { useTrainingHistory } from './use-training-history';
import { Badge, Button, ButtonLink, FIELD, Notice, PAGE } from './ui';
import { WeekView } from './week-view';

export type WorkspaceMode =
  | { kind: 'template'; template: ProgramTemplateDto }
  | { kind: 'new'; addExerciseId?: string }
  | { kind: 'program'; programId: string; created?: boolean };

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
  const [mine, setMine] = React.useState<WorkoutProgram | null>(null);
  const [focused, setFocused] = React.useState(todayDayIndex);
  const [defaults, setDefaults] = React.useState<ExerciseDefaults>({ sets: 3, mode: 'reps', target: 12, rest: 60 });
  const [activeDay, setActiveDay] = React.useState<number | null>(null);
  const [sessionOccurrence, setSessionOccurrence] = React.useState<string | undefined>();
  const [feedback, setFeedback] = React.useState<{ text: string; href?: string; linkLabel?: string } | null>(null);
  const [message, setMessage] = React.useState<{ tone: 'success' | 'error' | 'info'; text: string } | null>(
    mode.kind === 'program' && mode.created ? { tone: 'success', text: 'Đã lưu kế hoạch. Bấm “Áp dụng vào lịch” để xếp các buổi vào Lịch tập.' } : null);
  const [busy, setBusy] = React.useState<'save' | 'use' | 'unapply' | 'archive' | null>(null);
  const [applyOpen, setApplyOpen] = React.useState(false);
  const [quickAdd, setQuickAdd] = React.useState<ExerciseCard | null>(mode.kind === 'new' && mode.addExerciseId ? byId.get(mode.addExerciseId) ?? null : null);
  const [imported, setImported] = React.useState(false);
  const createKey = React.useRef<{ body: string; key: string } | null>(null);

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
   * Today's session of a saved plan belongs to today's scheduled occurrence of the same plan, when
   * there is one still open: the log then counts as "Theo lịch" and the occurrence is completed.
   */
  const startSession = async (dayIndex: number) => {
    setSessionOccurrence(undefined);
    const weekday = state.days[dayIndex]?.weekday;
    const planId = program?.days.find(d => d.weekday === weekday)?.planId;
    if (planId && dayIndex === todayDayIndex && !editor.dirty) {
      try {
        const from = localInstant(todayIso + 'T00:00', userTimeZone).toString();
        const to = localInstant(addDays(todayIso, 1) + 'T00:00', userTimeZone).toString();
        const range = new URLSearchParams({ from, to, limit: '100' }).toString();
        const [occurrences, logs] = await Promise.all([
          apiJson<{ items: { id: string; planId: string; status: string; startAt: string }[] }>('/api/v1/workout-occurrences?' + range),
          apiJson<{ items: { occurrenceId?: string }[] }>('/api/v1/progress/logs?' + range),
        ]);
        const logged = new Set((logs.data?.items ?? []).map(l => l.occurrenceId));
        const open = (occurrences.data?.items ?? [])
          .filter(o => o.planId === planId && o.status === 'SCHEDULED' && !logged.has(o.id))
          .sort((a, b) => a.startAt.localeCompare(b.startAt));
        if (logs.ok && open[0]) setSessionOccurrence(open[0].id);
      } catch { /* A session without an occurrence is still saved to the log. */ }
    }
    setActiveDay(dayIndex);
  };

  const editable = mode.kind === 'new' || (mode.kind === 'program' && program?.status === 'ACTIVE');
  useUnsaved(editable && editor.dirty);
  const days = state.days;
  const training = days.filter(d => !isRest(d));
  const applied = Boolean(program?.schedule);
  const programExerciseIds = new Set(training.flatMap(d=>d.exercises.map(e=>e.exerciseId)));
  const loggedExercises = [...programExerciseIds].filter(id=>history.recentExerciseIds.has(id)).length;
  const order = days.map((_, i) => (todayDayIndex + i) % 7);
  const startDay = order.map(i => days[i]).find(d => !isRest(d));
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

  async function useTemplate() {
    if (!template || busy) return;
    setBusy('use'); setMessage(null);
    const res = await programsApi.create(draft(), newIdempotencyKey('program-' + template.id));
    if (res.ok && res.data) { router.push(`/ke-hoach-tap/cua-toi/${res.data.id}?moi=1`); return; }
    setMessage({ tone: 'error', text: programError(res) });
    setBusy(null);
  }

  async function apply(startDate: string, startLocalTime: string) {
    if (!program) return 'Kế hoạch chưa được lưu.';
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
    if (!program || busy || !window.confirm('Gỡ kế hoạch khỏi lịch? Các buổi sắp tới sẽ bị hủy; buổi đã tập vẫn giữ trong nhật ký.')) return;
    setBusy('unapply'); setMessage(null);
    const res = await programsApi.unapply(program.id);
    if (res.ok && res.data) { setProgram(res.data); setMessage({ tone: 'success', text: 'Đã gỡ kế hoạch khỏi lịch.' }); }
    else setMessage({ tone: 'error', text: programError(res) });
    setBusy(null);
  }

  async function archive() {
    if (!program || busy || !window.confirm(`Lưu trữ “${program.name}”? Kế hoạch sẽ chuyển sang mục Đã lưu trữ.`)) return;
    setBusy('archive'); setMessage(null);
    const res = await programsApi.archive(program);
    if (res.ok) { editor.reset(state); router.push('/ke-hoach-tap/cua-toi'); return; }
    setMessage({ tone: 'error', text: programError(res) });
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
    ...(program?.schedule ? [{ label: 'Lịch', value: `${program.schedule.variedTimes?'Nhiều khung giờ':program.schedule.startLocalTime} · ${shortDate(program.schedule.startDate)}${program.schedule.endDate ? ` → ${shortDate(program.schedule.endDate)}` : ''}` }] : []),
  ];
  const back = mode.kind === 'template' ? { href: '/ke-hoach-tap', label: 'Thư viện lộ trình' } : { href: '/ke-hoach-tap/cua-toi', label: 'Kế hoạch của tôi' };
  const startButton = startDay && (
    <Button variant="primary" onClick={() => void startSession(startDay.dayIndex)}>
      <Play size={15} fill="currentColor" aria-hidden="true" />
      {startDay.dayIndex === todayDayIndex ? `Tập hôm nay (${startDay.shortLabel})` : `Tập buổi kế tiếp (${startDay.shortLabel})`}
    </Button>
  );

  let actions: React.ReactNode;
  if (mode.kind === 'template') {
    actions = <>
      {startButton}
      {mine
        ? <ButtonLink variant="accent" href={`/ke-hoach-tap/cua-toi/${mine.id}`}><CalendarCheck size={15} /> Mở kế hoạch của bạn</ButtonLink>
        : <Button variant="accent" onClick={useTemplate} disabled={busy === 'use' || !training.length}>
            {busy === 'use' ? <Loader2 size={15} className="animate-spin" /> : <Copy size={15} />} Dùng lộ trình này
          </Button>}
    </>;
  } else if (mode.kind === 'program' && program) {
    actions = program.status === 'ARCHIVED' ? null : <>
      {applied ? startButton : startDay && <Button onClick={() => void startSession(startDay.dayIndex)}><Play size={15} aria-hidden="true" /> Tập thử buổi kế tiếp</Button>}
      {applied
        ? <Button onClick={unapply} disabled={busy === 'unapply'}><CalendarX size={15} /> Gỡ khỏi lịch</Button>
        : <Button variant="primary" onClick={() => setApplyOpen(true)} disabled={!training.length || editor.dirty}
            title={editor.dirty ? 'Lưu thay đổi trước khi áp dụng' : undefined}><CalendarPlus size={15} /> Áp dụng vào lịch</Button>}
      {!applied && <Button variant="ghost" onClick={archive} disabled={busy === 'archive'}><Archive size={15} /> Lưu trữ</Button>}
    </>;
  }

  const badges = <>
    {template && <Badge tone="accent">{template.level}</Badge>}
    {mode.kind !== 'new' && <Badge tone="success">{template ? 'Lộ trình mẫu' : source ? 'Từ lộ trình mẫu' : 'Tự thiết kế'}</Badge>}
    {mode.kind !== 'new' && <Badge>{sessionsLabel}</Badge>}
    {applied && <Badge tone="solid"><CalendarCheck size={12} aria-hidden="true" /> Có lịch {Math.min(program?.schedule?.scheduleIds.length??0,training.length)}/{training.length} buổi{program?.schedule?.endDate ? ` · đến ${shortDate(program.schedule.endDate)}` : ''}</Badge>}
    {program?.status === 'ARCHIVED' && <Badge>Đã lưu trữ</Badge>}
  </>;

  const metaFields = editable && (
    <section aria-label="Thông tin chương trình" className="grid gap-3 rounded-lg border border-border bg-card p-4 sm:grid-cols-[minmax(0,1fr)_10rem]">
      <label className="space-y-1">
        <span className="block text-[11px] font-semibold text-muted-foreground">Tên chương trình</span>
        <input type="text" maxLength={60} value={state.name} onChange={e => editor.setMeta({ name: e.target.value })} placeholder="Ví dụ: Giảm mỡ buổi tối" className={cn(FIELD, 'font-semibold')} />
      </label>
      <label className="space-y-1">
        <span className="block text-[11px] font-semibold text-muted-foreground">Thời lượng</span>
        <select value={state.durationWeeks} onChange={e => editor.setMeta({ durationWeeks: Number(e.target.value) })} className={FIELD}>
          {[...new Set([...WEEK_OPTIONS, state.durationWeeks])].sort((a, b) => a - b).map(w => <option key={w} value={w}>{w} tuần</option>)}
        </select>
      </label>
    </section>
  );

  const week = (
    <WeekView days={days} todayDayIndex={todayDayIndex} focused={focused} onFocus={focus} editor={editable ? editor : undefined}
      byId={byId} catalogExercises={catalogExercises} historyMap={history.historyMap} recentExerciseIds={history.recentExerciseIds}
      onStart={day => void startSession(day)} feedback={feedback} emptyHint="Kế hoạch chưa có bài nào. Chọn ngày và thêm bài từ thư viện để bắt đầu." />
  );

  return (
    <div className={cn('w-full', editable ? 'pb-32' : 'pb-20')}>
      {activeDay !== null && days[activeDay] && (
        <ActiveWorkoutSession templateTitle={state.name} dayLabel={days[activeDay].fullLabel} dayTitle={days[activeDay].title}
          exercises={days[activeDay].exercises} historyMap={history.historyMap} poseLinks={poseLinks} occurrenceId={sessionOccurrence} ownerId={ownerId} storageKey={(programId??template?.id??'draft')+':'+days[activeDay].weekday}
          onClose={() => setActiveDay(null)}
          onSaved={logId => {
            setFeedback({ text: 'Đã hoàn thành và lưu vào Nhật ký tập luyện.', href: `/app/nhat-ky/${encodeURIComponent(logId)}`, linkLabel: 'Xem kết quả' });
            history.reload();
          }} />
      )}

      <ProgramHeader back={back} badges={mode.kind === 'new' ? undefined : badges}
        title={mode.kind === 'new' ? 'Tạo chương trình tập' : state.name.trim() || 'Kế hoạch'}
        subtitle={template ? template.subtitle : source ? <>Tạo từ lộ trình mẫu <a href={`/ke-hoach-tap/${source.id}`} className="font-semibold text-[#8a6500] dark:text-[#fcc100]">{source.title}</a>. </> : undefined}
        stats={stats} progress={applied ? { done: loggedExercises, total: programExerciseIds.size } : undefined} actions={actions} />

      <div className={`${PAGE} space-y-6 pt-8`}>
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
        {template && (
          <Notice tone="info">
            {mine ? <>Bạn đã có kế hoạch từ lộ trình này: <strong>{mine.name}</strong>. Mở kế hoạch của bạn để sửa bài hoặc xếp lịch.</>
              : <>Đây là lộ trình mẫu. Bấm <strong>Dùng lộ trình này</strong> để tạo bản riêng: bạn sửa bài, đổi ngày và xếp vào lịch trên bản đó.</>}
          </Notice>
        )}
        {program?.status === 'ARCHIVED' && <Notice tone="info">Kế hoạch này đã lưu trữ nên chỉ xem được. Bạn vẫn có thể bắt đầu tập một buổi.</Notice>}
        {applied && editable && <Notice tone="info" className="text-xs">Kế hoạch đang trong lịch: khi lưu thay đổi, các buổi sắp tới cập nhật theo; bỏ một ngày sẽ hủy lịch của ngày đó.</Notice>}

        {quickAdd && editable && (
          <section aria-label="Thêm nhanh bài tập" className="rounded-lg border border-[#fcc100] bg-[#fcc100]/10 p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-foreground">Thêm &ldquo;{quickAdd.nameVi}&rdquo; vào ngày nào?</h2>
                <p className="text-xs text-muted-foreground">Bấm một ngày để thêm với thông số mặc định; bấm lại để bỏ.</p>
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
          </section>
        )}

        {editable ? (
          <>
            {metaFields}
            <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-start">
              {week}
              <ExercisePicker days={days} focused={focused} exercises={catalogExercises} muscleLabels={muscleLabels}
                defaults={defaults} onDefaults={setDefaults} onToggle={card => toggle(card)} />
            </div>
          </>
        ) : week}
      </div>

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

      {program && (
        <ApplyDialog open={applyOpen} onClose={() => setApplyOpen(false)} name={program.name} weekdays={program.days.map(day => day.weekday)}
          weeks={program.durationWeeks} todayIso={todayIso} onApply={apply} />
      )}
    </div>
  );
}

export type { PlannerDay };
