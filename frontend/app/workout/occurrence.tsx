'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { CalendarDays, Dumbbell, Play } from 'lucide-react';
import { workout, occurrenceStatus, type Occurrence } from './api';
import { Feedback, useResource } from './shared';
import type { ActiveExerciseInput } from '../../components/active-workout-session';
import type { ExerciseCard } from '../catalog';
import { useTrainingHistory } from '../../components/planner/use-training-history';
import { localValue, todayIn } from './time';
import { splitPlanName } from './calendar';
import { PoseBadge } from '../../components/pose-badge';
import { Badge, Button, ButtonLink, ExerciseRow, Notice } from '../../components/ui/page-kit';
import { imageOf, sessionMedia } from '../../components/planner/schedule-utils';
import { toast } from '../../lib/toast';

/** "Chủ Nhật": the day the session is held, as a live session labels its log. */
const weekdayName = (instant: string, zone: string) => {
  const name = new Intl.DateTimeFormat('vi-VN', { timeZone: zone, weekday: 'long' }).format(new Date(instant));
  return name.charAt(0).toUpperCase() + name.slice(1);
};
const ActiveWorkoutSession = dynamic(() => import('../../components/active-workout-session').then(mod => mod.ActiveWorkoutSession), {
  ssr: false,
  loading: () => (
    <div role="status" className="fixed inset-0 z-50 grid place-items-center bg-background/95 text-sm text-muted-foreground">Đang mở buổi tập…</div>
  ),
});

type PreparationProps = { catalogExercises: ExerciseCard[]; poseLinks: Record<string, string>; ownerId: string };
const ROW = 'flex items-center justify-center gap-2 border-t border-border py-4 font-display text-lg text-foreground uppercase no-underline hover:text-primary-ink';
const DONE = ['COMPLETED', 'PARTIALLY_COMPLETED', 'SKIPPED'];
const time = (instant: string, zone: string) => new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: zone }).format(new Date(instant));
const day = (instant: string, zone: string) => new Intl.DateTimeFormat('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric', timeZone: zone }).format(new Date(instant));

function Details({ initial, catalogExercises, poseLinks, ownerId }: { initial: Occurrence } & PreparationProps) {
  const item = initial;
  const [note, setNote] = useState(''), [open, setOpen] = useState(false), [savedId, setSavedId] = useState('');
  const history = useTrainingHistory();
  const names = splitPlanName(item.planName), zone = item.timeZone;
  const canceled = item.status === 'CANCELED';
  const logged = Boolean(savedId) || DONE.includes(item.session?.status ?? '');
  const inProgress = ['STARTED', 'PAUSED'].includes(item.session?.status ?? '');
  // The log of a done session; null once it was deleted (the session stays done so it is not logged twice).
  const [logId, setLogId] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    if (savedId || !DONE.includes(item.session?.status ?? '')) return;
    const c = new AbortController();
    const q = new URLSearchParams({ from: new Date(Date.parse(item.startAt) - 14 * 86400000).toISOString(), to: new Date(Date.now() + 86400000).toISOString(), limit: '100' });
    workout<{ items: { id: string; occurrenceId?: string }[] }>('progress/logs?' + q, { signal: c.signal })
      .then(res => { if (!c.signal.aborted) setLogId(res.data.items.find(l => l.occurrenceId === item.id)?.id ?? null); })
      .catch(() => undefined);
    return () => c.abort();
  }, [item.id, item.startAt, item.session?.status, savedId]);
  const exercises: ActiveExerciseInput[] = item.plannedExercises.map(row => ({
    exerciseId: row.exerciseId, slug: catalogExercises.find(e => e.id === row.exerciseId)?.slug ?? '', nameVi: row.exerciseNameVi, sets: row.sets,
    targetReps: row.targetReps, targetDurationSeconds: row.targetDurationSeconds, restSeconds: row.restSeconds ?? 60,
  }));
  const tone = canceled ? 'muted' : logged ? 'success' : 'accent';

  const minutes = Math.round((Date.parse(item.endAt) - Date.parse(item.startAt)) / 60000);
  const totalSets = item.plannedExercises.reduce((sum, row) => sum + row.sets, 0);
  // A session is trained on its own day; one already running may be finished later.
  const today = todayIn(zone);
  const upcoming = !inProgress && localValue(item.startAt, zone).slice(0, 10) > today;
  const passed = !inProgress && localValue(item.endAt, zone).slice(0, 10) < today;
  // ?tap=1 means "the session is open": links from Tổng quan use it, and a reload returns to the session.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get('tap') !== '1') return;
    if (!canceled && !logged && !upcoming && !passed && exercises.length) setOpen(true);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const wasOpen = useRef(false);
  useEffect(() => {
    if (!open && !wasOpen.current) return;
    wasOpen.current = open;
    const url = new URL(window.location.href);
    if (open) url.searchParams.set('tap', '1'); else url.searchParams.delete('tap');
    window.history.replaceState(window.history.state, '', url);
  }, [open]);

  return (
    <div>
      <header className="bg-[#161616] px-4 py-14 text-center text-white sm:py-20">
        <p className="mb-2"><Badge tone={tone}>{savedId ? 'Đã hoàn thành' : occurrenceStatus(item)}</Badge></p>
        <h1 className="font-display text-4xl leading-[1.2] font-extrabold text-balance sm:text-6xl">{names.day.replace(/^(T[2-7]|CN): /, '')}</h1>
        {names.program && <p className="font-display text-xl text-white/70 uppercase">{names.program}</p>}
        <dl className="mx-auto mt-8 grid max-w-sm grid-cols-3 gap-3">
          {[[minutes, 'phút'], [item.plannedExercises.length, 'bài tập'], [totalSets, 'hiệp']].map(([value, label]) => (
            <div key={label} className="flex aspect-square flex-col-reverse items-center justify-center border border-white/50">
              <dt className="font-display text-sm text-white/70 uppercase">{label}</dt><dd className="font-display text-3xl font-bold">{value}</dd>
            </div>
          ))}
        </dl>
      </header>
      <div className="bg-muted px-4 py-8 text-center">
        <p><span className="inline-block first-letter:uppercase">{day(item.startAt, zone)}</span> · {time(item.startAt, zone)}–{time(item.endAt, zone)}</p>
        {!canceled && (
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            {logged ? (
              logId === null && !savedId && item.session?.status !== 'SKIPPED'
                ? <p className="text-sm text-muted-foreground">Kết quả tập của buổi này đã bị xóa; buổi vẫn tính là đã tập nên không ghi lại được.</p>
                : <ButtonLink href={savedId || logId ? '/ket-qua-tap/' + (savedId || logId) : '/ket-qua-tap'} variant="primary">Xem kết quả buổi tập</ButtonLink>
            ) : (
              <>
                <Button variant="primary" disabled={!exercises.length || upcoming || passed} onClick={() => setOpen(true)}><Play size={16} aria-hidden="true" />{inProgress ? 'Tiếp tục buổi tập' : 'Bắt đầu buổi tập'}</Button>
                {upcoming && <p className="text-sm text-muted-foreground">Chưa đến ngày tập.</p>}
                {passed && <p className="text-sm text-muted-foreground">Buổi này đã qua ngày nên không tập được nữa.</p>}
              </>
            )}
          </div>
        )}
        {note && <Notice tone="success" className="mx-auto mt-4 max-w-md">{note}</Notice>}
      </div>
      <div className="w-full">
        <section>
          <h2 className="mt-10 mb-4 text-center text-xl font-normal text-muted-foreground">Bài trong buổi tập · {item.plannedExercises.length}</h2>
          <ol className="m-0 list-none divide-y divide-border border border-border bg-card px-3 sm:px-4">
            {item.plannedExercises.map((row, i) => {
              const exercise = catalogExercises.find(e => e.id === row.exerciseId);
              const img = exercise ? imageOf(exercise) : undefined;
              return (
                <li key={i}>
                  <ExerciseRow index={i + 1} name={<>{row.exerciseNameVi}{Object.hasOwn(poseLinks, row.exerciseId) && <span className="ml-2 align-middle"><PoseBadge /></span>}</>}
                    media={img ? <img src={img} alt="" loading="lazy" className="h-full w-full object-contain p-1" /> : <span className="grid h-full place-items-center"><Dumbbell size={18} className="text-muted-foreground" aria-hidden="true" /></span>}
                    detail={<>{row.sets} × {row.targetReps !== undefined ? row.targetReps + ' lần' : row.targetDurationSeconds + ' giây'}{row.restSeconds !== undefined ? ', nghỉ ' + row.restSeconds + ' giây' : ''}</>}
                    trailing={
                      <span className="flex shrink-0 flex-col items-end gap-1 text-xs font-semibold sm:flex-row sm:gap-3">
                        <Link target="_blank" rel="noopener noreferrer" className="inline-flex min-h-8 items-center text-muted-foreground hover:text-foreground" href={exercise?.slug ? '/bai-tap/' + exercise.slug : '/bai-tap?q=' + encodeURIComponent(row.exerciseNameVi)}>Hướng dẫn</Link>
                      </span>
                    } />
                </li>
              );
            })}
          </ol>
        </section>
        <div className="mt-10 border-b border-border">
          <Link href={'/ke-hoach-tap/buoi/' + item.planId} className={ROW}><Dumbbell size={18} aria-hidden="true" />Xem kế hoạch</Link>
          <Link href={'/app/lich?' + new URLSearchParams({ scheduleId: item.scheduleId })} className={ROW}><CalendarDays size={18} aria-hidden="true" />Sửa lịch lặp của buổi này</Link>
        </div>
      </div>

      {open && <ActiveWorkoutSession templateTitle={names.program ?? names.day} dayLabel={weekdayName(item.startAt, zone)} dayTitle={names.day} exercises={exercises}
        historyMap={history.historyMap} poseLinks={poseLinks} ownerId={ownerId} images={sessionMedia(catalogExercises)} occurrenceId={item.id} onClose={() => setOpen(false)}
        onSaved={logId => { setSavedId(logId); setNote('Đã lưu kết quả buổi tập.'); toast.success('Đã lưu kết quả buổi tập.'); history.reload(); }} />}
    </div>
  );
}

export function OccurrenceDetail({ id, catalogExercises, poseLinks, ownerId }: { id: string } & PreparationProps) {
  const { data, error, retry } = useResource<Occurrence>('workout-occurrences/' + id);
  if (error) return <Feedback error={error} retry={retry} />;
  if (!data) return <p role="status" className="py-6 text-center text-sm text-muted-foreground">Đang tải buổi tập...</p>;
  return <Details key={data.id + ':' + data.version} initial={data} catalogExercises={catalogExercises} poseLinks={poseLinks} ownerId={ownerId} />;
}
