'use client';
import Link from 'next/link';
import { useRef, useState, type FormEvent } from 'react';
import { Camera, CalendarClock, ChevronDown, Dumbbell, Play } from 'lucide-react';
import { workout, WorkoutError, occurrenceStatus, type Occurrence } from './api';
import { Confirm, Feedback, useResource, useUnsaved } from './shared';
import { ActiveWorkoutSession, type ActiveExerciseInput } from '../../components/active-workout-session';
import type { ExerciseCard } from '../catalog';
import { useTrainingHistory } from '../../components/planner/use-training-history';
import { label, localInstant, localValue } from './time';
import { splitPlanName } from './calendar';
import { Badge, Button, ButtonLink, ExerciseRow, FIELD, LABEL, Notice, SectionHeading } from '../../components/ui/page-kit';
import { imageOf } from '../../components/planner/schedule-utils';

type PreparationProps = { catalogExercises: ExerciseCard[]; poseLinks: Record<string, string>; ownerId: string };
const DONE = ['COMPLETED', 'PARTIALLY_COMPLETED', 'SKIPPED'];
const time = (instant: string, zone: string) => new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: zone }).format(new Date(instant));
const day = (instant: string, zone: string) => new Intl.DateTimeFormat('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric', timeZone: zone }).format(new Date(instant));

/** Move this one occurrence to another time in its own zone, or cancel it. Closed until asked for. */
function Reschedule({ item, etag, onChanged }: { item: Occurrence; etag: string | null; onChanged: (next: Occurrence, etag: string | null, note: string) => void }) {
  const [local, setLocal] = useState(localValue(item.startAt, item.timeZone));
  const [duration, setDuration] = useState((Date.parse(item.endAt) - Date.parse(item.startAt)) / 60000);
  const [dirty, setDirty] = useState(false), [pending, setPending] = useState(false), [error, setError] = useState<unknown>();
  const active = useRef(false); useUnsaved(dirty);
  async function move(e: FormEvent) {
    e.preventDefault(); if (active.current) return; active.current = true; setPending(true); setError(undefined);
    try {
      let start; try { start = localInstant(local, item.timeZone); } catch { throw new WorkoutError(422, 'INVALID_OCCURRENCE'); }
      const result = await workout<Occurrence>('workout-occurrences/' + item.id, { method: 'PATCH', match: etag ?? undefined,
        body: { startAt: start.toString(), endAt: start.add({ minutes: duration }).toString(), timeZone: item.timeZone } });
      setDirty(false); onChanged(result.data, result.etag, 'Đã dời buổi tập sang ' + time(result.data.startAt, item.timeZone) + ', ' + day(result.data.startAt, item.timeZone) + '.');
    } catch (err) { setError(err); } finally { active.current = false; setPending(false); }
  }
  return (
    <details className="group rounded-lg border border-border bg-card">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-sm font-semibold text-foreground">
        <span className="inline-flex items-center gap-2"><CalendarClock size={16} className="text-muted-foreground" />Dời hoặc hủy buổi này</span>
        <ChevronDown size={16} className="text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>
      <div className="space-y-4 border-t border-border px-4 py-4">
        <form onSubmit={move} aria-label="Dời buổi tập" className="grid gap-3">
          <label className="space-y-1"><span className={LABEL}>Ngày giờ mới</span>
            <input className={FIELD} type="datetime-local" required value={local} onChange={e => { setLocal(e.target.value); setDirty(true); }} /></label>
          <label className="space-y-1"><span className={LABEL}>Thời lượng (phút)</span>
            <input className={FIELD} type="number" min={5} max={240} required value={duration} onChange={e => { setDuration(Number(e.target.value)); setDirty(true); }} /></label>
          <Button type="submit" variant="primary" disabled={pending || !dirty}>{pending ? 'Đang lưu...' : 'Lưu giờ mới'}</Button>
        </form>
        <p className="text-xs text-muted-foreground">Chỉ đổi buổi này; các tuần khác của lịch lặp giữ nguyên. Giờ theo {item.timeZone}.</p>
        {!!error && <Feedback error={error} />}
        <div className="border-t border-border pt-3">
          <Confirm label="Hủy buổi này" disabled={pending} description="Chỉ hủy buổi này. Lịch lặp và các buổi khác giữ nguyên, nhật ký đã ghi không bị xóa."
            onConfirm={async () => {
              await workout('workout-occurrences/' + item.id + '/cancel', { method: 'POST', match: etag ?? undefined });
              setDirty(false); onChanged({ ...item, status: 'CANCELED', version: item.version + 1 }, null, 'Đã hủy buổi tập.');
            }} />
        </div>
      </div>
    </details>
  );
}

function Details({ initial, initialEtag, catalogExercises, poseLinks, ownerId, retry }: { initial: Occurrence; initialEtag: string | null; retry: () => void } & PreparationProps) {
  const [item, setItem] = useState(initial), [etag, setEtag] = useState(initialEtag);
  const [note, setNote] = useState(''), [open, setOpen] = useState(false), [savedId, setSavedId] = useState('');
  const history = useTrainingHistory();
  const names = splitPlanName(item.planName), zone = item.timeZone;
  const canceled = item.status === 'CANCELED';
  const logged = Boolean(savedId) || DONE.includes(item.session?.status ?? '');
  const inProgress = ['STARTED', 'PAUSED'].includes(item.session?.status ?? '');
  const movable = !canceled && !logged && !inProgress && Date.parse(item.startAt) > Date.now();
  const exercises: ActiveExerciseInput[] = item.plannedExercises.map(row => ({
    exerciseId: row.exerciseId, slug: catalogExercises.find(e => e.id === row.exerciseId)?.slug ?? '', nameVi: row.exerciseNameVi, sets: row.sets,
    targetReps: row.targetReps, targetDurationSeconds: row.targetDurationSeconds, restSeconds: row.restSeconds ?? 60,
  }));
  const tone = canceled ? 'muted' : logged ? 'success' : 'accent';

  const minutes = Math.round((Date.parse(item.endAt) - Date.parse(item.startAt)) / 60000);
  const totalSets = item.plannedExercises.reduce((sum, row) => sum + row.sets, 0);
  const firstPose = item.plannedExercises.map(row => poseLinks[row.exerciseId]).find(Boolean);

  return (
    <div className="space-y-5">
      <header className="space-y-3 border-b border-border pb-5">
        <div className="flex flex-wrap items-center gap-2">
          {names.program && <p className="text-sm font-medium text-muted-foreground">{names.program}</p>}
          <Badge tone={tone}>{savedId ? 'Đã hoàn thành' : occurrenceStatus(item)}</Badge>
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">{names.day}</h1>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <span>{minutes} phút · {item.plannedExercises.length} bài · {totalSets} hiệp</span>
        </div>
        {!canceled && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {logged ? (
              <ButtonLink href={savedId ? '/app/nhat-ky/' + savedId : '/app/nhat-ky'} variant="primary">Xem nhật ký buổi tập</ButtonLink>
            ) : (
              <>
                <Button variant="primary" disabled={!exercises.length} onClick={() => setOpen(true)}><Play size={16} aria-hidden="true" />{inProgress ? 'Tiếp tục buổi tập' : 'Bắt đầu buổi tập'}</Button>
                {firstPose && <ButtonLink href={'/app/tap-ai?exercise=' + encodeURIComponent(firstPose)} variant="outline"><Camera size={16} aria-hidden="true" />Tập với camera AI</ButtonLink>}
                <ButtonLink variant="ghost" href={'/app/nhat-ky/moi?occurrenceId=' + item.id}>Ghi kết quả</ButtonLink>
              </>
            )}
          </div>
        )}
      </header>
      {note && <Notice tone="success">{note}</Notice>}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-start">
        <section className="min-w-0 space-y-3">
          <SectionHeading title="Bài trong buổi tập" count={item.plannedExercises.length}
            action={<Link href={'/app/chuong-trinh/' + item.planId} className="text-sm font-semibold text-primary-ink hover:underline">Xem kế hoạch</Link>} />
          <ol className="m-0 list-none divide-y divide-border rounded-xl border border-border bg-card px-3 sm:px-4">
            {item.plannedExercises.map((row, i) => {
              const exercise = catalogExercises.find(e => e.id === row.exerciseId), poseId = poseLinks[row.exerciseId];
              const img = exercise ? imageOf(exercise) : undefined;
              return (
                <li key={i}>
                  <ExerciseRow index={i + 1} name={row.exerciseNameVi}
                    media={img ? <img src={img} alt="" loading="lazy" className="h-full w-full object-contain p-1" /> : <span className="grid h-full place-items-center"><Dumbbell size={18} className="text-muted-foreground" aria-hidden="true" /></span>}
                    detail={<>{row.sets} × {row.targetReps !== undefined ? row.targetReps + ' lần' : row.targetDurationSeconds + ' giây'}{row.restSeconds !== undefined ? ', nghỉ ' + row.restSeconds + ' giây' : ''}</>}
                    trailing={
                      <span className="flex shrink-0 flex-col items-end gap-1 text-xs font-semibold sm:flex-row sm:gap-3">
                        <Link target="_blank" rel="noopener noreferrer" className="inline-flex min-h-8 items-center text-muted-foreground hover:text-foreground" href={exercise?.slug ? '/bai-tap/' + exercise.slug : '/bai-tap?q=' + encodeURIComponent(row.exerciseNameVi)}>Hướng dẫn</Link>
                        {poseId && !canceled && !logged && <Link className="inline-flex min-h-8 items-center text-primary-ink hover:underline" href={'/app/tap-ai?exercise=' + encodeURIComponent(poseId)}>Tập với AI</Link>}
                      </span>
                    } />
                </li>
              );
            })}
          </ol>
        </section>

        <section aria-labelledby="occurrence-schedule" className="space-y-3 rounded-lg border border-border bg-card p-4">
          <h2 id="occurrence-schedule" className="text-base font-bold text-foreground">Lịch của buổi tập</h2>
          <p className="text-sm text-muted-foreground"><span className="inline-block first-letter:uppercase">{day(item.startAt, zone)}</span> · {time(item.startAt, zone)}–{time(item.endAt, zone)}</p>
          {movable && <Reschedule key={item.version} item={item} etag={etag} onChanged={(next, nextEtag, text) => { setItem(next); setEtag(nextEtag); setNote(text); if (!nextEtag) retry(); }} />}
          <Link href={'/app/lich?' + new URLSearchParams({ scheduleId: item.scheduleId })} className="inline-flex text-sm font-semibold text-primary-ink hover:underline">Sửa lịch lặp của buổi này</Link>
        </section>
      </div>

      {open && <ActiveWorkoutSession templateTitle={names.program ?? names.day} dayLabel={label(item.startAt, zone)} dayTitle={names.day} exercises={exercises}
        historyMap={history.historyMap} poseLinks={poseLinks} ownerId={ownerId} occurrenceId={item.id} onClose={() => setOpen(false)}
        onSaved={logId => { setSavedId(logId); setNote('Đã lưu nhật ký buổi tập.'); history.reload(); }} />}
    </div>
  );
}

export function OccurrenceDetail({ id, catalogExercises, poseLinks, ownerId }: { id: string } & PreparationProps) {
  const { data, etag, error, retry } = useResource<Occurrence>('workout-occurrences/' + id);
  if (error) return <Feedback error={error} retry={retry} />;
  if (!data) return <p role="status" className="py-6 text-center text-sm text-muted-foreground">Đang tải buổi tập...</p>;
  return <Details key={data.id + ':' + data.version} initial={data} initialEtag={etag ?? null} catalogExercises={catalogExercises} poseLinks={poseLinks} ownerId={ownerId} retry={retry} />;
}
