'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Plus, Search, Trash2, X } from 'lucide-react';
import { workout, WorkoutError, type Occurrence, type Page } from '../workout/api';
import { Feedback, useCreateKey, useResource, useUnsaved } from '../workout/shared';
import { label, localInstant, localValue } from '../workout/time';
import { Badge, Button, ButtonLink, FIELD, LABEL, Loading, Notice, Panel, StatRow, TEXTAREA } from '../../components/ui/page-kit';
import { cn } from '../../lib/utils';
import { SOURCE, dayTimeLabel, durationLabel, formatNumber, logTotals, sessionTitle } from './log-format';
import type { ActualSet, Log } from './types';

type SetRow = Omit<ActualSet, 'exerciseId' | 'ordinal'> & { key: string };
type Group = { exerciseId: string; exerciseNameVi: string; sets: SetRow[] };
const MAX_SETS = 200;
const id = () => crypto.randomUUID();

/** Sets of a log or a planned occurrence, grouped by exercise in first-seen order. */
function toGroups(sets: (ActualSet & { exerciseNameVi: string })[]): Group[] {
  const groups = new Map<string, Group>();
  for (const s of [...sets].sort((a, b) => a.ordinal - b.ordinal)) {
    const g = groups.get(s.exerciseId) ?? { exerciseId: s.exerciseId, exerciseNameVi: s.exerciseNameVi, sets: [] };
    g.sets.push({ repetitions: s.repetitions, durationSeconds: s.durationSeconds, weightKg: s.weightKg, rpe: s.rpe, key: id() });
    groups.set(s.exerciseId, g);
  }
  // Keep the exercise order the log was written in, not the order of ordinals.
  const order = [...new Set(sets.map(s => s.exerciseId))];
  return order.map(e => groups.get(e)!);
}

function fromOccurrence(occurrence: Occurrence): { groups: Group[]; limited: boolean } {
  let count = 0;
  const groups: Group[] = [];
  for (const item of occurrence.plannedExercises) {
    const sets: SetRow[] = [];
    for (let n = 0; n < item.sets; n++) {
      count++;
      if (count <= MAX_SETS) sets.push({ key: id() });
    }
    if (sets.length) groups.push({ exerciseId: item.exerciseId, exerciseNameVi: item.exerciseNameVi, sets });
  }
  return { groups, limited: count > MAX_SETS };
}

const clean = (row: SetRow) => Object.fromEntries(Object.entries({ repetitions: row.repetitions, durationSeconds: row.durationSeconds, weightKg: row.weightKg, rpe: row.rpe }).filter(([, v]) => v !== undefined));
const num = (value: string) => (value === '' ? undefined : Number(value));

function Editor({ initial, initialEtag, occurrence, zone, now, saved }: { initial?: Log; initialEtag?: string | null; occurrence?: Occurrence; zone: string; now: string; saved?: boolean }) {
  const router = useRouter();
  const prepared = initial ? { groups: toGroups(initial.sets), limited: false } : occurrence ? fromOccurrence(occurrence) : { groups: [], limited: false };
  const [log, setLog] = useState(initial), [etag, setEtag] = useState(initialEtag);
  const [at, setAt] = useState(localValue(initial?.performedAt ?? (occurrence && Date.parse(occurrence.startAt) < Date.parse(now) ? occurrence.startAt : now), zone));
  const [duration, setDuration] = useState(initial?.durationSeconds);
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [groups, setGroups] = useState<Group[]>(prepared.groups);
  const [dirty, setDirty] = useState(false), [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(), [success, setSuccess] = useState(saved ? 'Đã lưu nhật ký.' : '');
  const [confirmDelete, setConfirmDelete] = useState(false), [deleted, setDeleted] = useState(false);
  const active = useRef(false), createKey = useCreateKey();
  useUnsaved(dirty);

  const touch = () => { setDirty(true); setSuccess(''); };
  const setCount = groups.reduce((n, g) => n + g.sets.length, 0);
  const editGroups = (fn: (old: Group[]) => Group[]) => { setGroups(fn); touch(); };
  const patchSet = (exerciseId: string, key: string, patch: Partial<SetRow>) =>
    editGroups(old => old.map(g => (g.exerciseId === exerciseId ? { ...g, sets: g.sets.map(s => (s.key === key ? { ...s, ...patch } : s)) } : g)));
  const addSet = (exerciseId: string) => editGroups(old => old.map(g => {
    if (g.exerciseId !== exerciseId) return g;
    return { ...g, sets: [...g.sets, { key: id() }] };
  }));
  const removeSet = (exerciseId: string, key: string) =>
    editGroups(old => old.map(g => (g.exerciseId === exerciseId ? { ...g, sets: g.sets.filter(s => s.key !== key) } : g)).filter(g => g.sets.length));
  const addExercise = (choice: { id: string; nameVi: string }) => {
    if (groups.some(g => g.exerciseId === choice.id)) { addSet(choice.id); return; }
    editGroups(old => [...old, { exerciseId: choice.id, exerciseNameVi: choice.nameVi, sets: [{ key: id() }] }]);
  };

  const invalid = groups.some(g => g.sets.some(s => s.repetitions === undefined && s.durationSeconds === undefined));

  async function save(e: FormEvent) {
    e.preventDefault();
    if (active.current) return;
    active.current = true; setPending(true); setError(undefined); setSuccess('');
    try {
      let performedAt: string;
      try { performedAt = localInstant(at, zone).toString(); } catch { throw new WorkoutError(422, 'VALIDATION_ERROR'); }
      const occurrenceId = log?.occurrenceId ?? occurrence?.id;
      const body = {
        performedAt, notes,
        ...(occurrenceId ? { occurrenceId } : {}),
        ...(duration ? { durationSeconds: duration } : {}),
        // Ordinals are numbered per exercise in the order shown, so the API's uniqueness rule always holds.
        sets: groups.flatMap(g => g.sets.map((s, i) => ({ exerciseId: g.exerciseId, ordinal: i + 1, ...clean(s) }))),
      };
      const result = await workout<Log>('progress/logs' + (log ? '/' + log.id : ''), { method: log ? 'PUT' : 'POST', body, match: etag ?? undefined, key: log ? undefined : createKey(body) });
      setDirty(false);
      if (!log) { router.replace('/app/nhat-ky/' + result.data.id + '?saved=1'); return; }
      setLog(result.data); setEtag(result.etag); setGroups(toGroups(result.data.sets)); setSuccess('Đã lưu thay đổi.');
    } catch (err) { setError(err); } finally { active.current = false; setPending(false); }
  }

  async function remove() {
    if (!log) return;
    setPending(true); setError(undefined);
    try { await workout('progress/logs/' + log.id, { method: 'DELETE', match: etag ?? undefined }); setDirty(false); setDeleted(true); }
    catch (err) { setError(err); setConfirmDelete(false); } finally { setPending(false); }
  }

  const existing = error instanceof WorkoutError && error.code === 'OCCURRENCE_ALREADY_LOGGED'
    ? /^\/api\/v1\/progress\/logs\/([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/.exec(error.detail ?? '')?.[1] : undefined;
  const stale = error instanceof WorkoutError && error.status === 412;

  if (deleted) return (
    <Panel>
      <p className="text-sm font-semibold text-foreground" role="status">Đã xóa nhật ký.</p>
      <p className="text-sm text-muted-foreground">Số liệu không còn tính vào tiến độ. Buổi trong lịch liên kết (nếu có) vẫn được tính là đã ghi.</p>
      <div className="flex flex-wrap gap-2"><ButtonLink href="/app/nhat-ky" variant="primary">Về nhật ký</ButtonLink><ButtonLink href="/app/tien-do">Xem tiến độ</ButtonLink></div>
    </Panel>
  );

  const preview = logTotals({ sets: groups.flatMap(g => g.sets.map(s => ({ ...s, exerciseId: g.exerciseId, exerciseNameVi: g.exerciseNameVi, ordinal: 0 }))) });
  const occurrenceId = log?.occurrenceId ?? occurrence?.id;
  const title = sessionTitle(log?.notes);

  return (
    <form onSubmit={save} aria-label="Nhật ký buổi tập" className="space-y-5 pb-24">
      {log && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Badge tone={SOURCE[log.source].tone}>{SOURCE[log.source].label}</Badge>
          <span className="font-semibold text-foreground">{dayTimeLabel(log.performedAt, zone)}</span>
          {title && <span className="text-muted-foreground">{title}</span>}
        </div>
      )}

      <StatRow items={[
        { label: 'Hiệp', value: formatNumber(preview.sets) },
        { label: 'Rep', value: formatNumber(preview.reps) },
        { label: 'Khối lượng', value: formatNumber(preview.volumeKg), unit: 'kg' },
        { label: 'Thời lượng', value: duration ? durationLabel(duration) : '—' },
      ]} />

      {success && <Notice tone="success">{success} <Link href="/app/tien-do" className="font-semibold underline">Xem tiến độ</Link></Notice>}
      {!!error && <Feedback error={error} />}
      {existing && <Notice tone="info">Buổi này đã có nhật ký. <Link href={'/app/nhat-ky/' + existing} className="font-semibold underline">Mở nhật ký đã ghi</Link></Notice>}
      {stale && <Notice tone="info">Nhật ký đã được sửa ở nơi khác. <button type="button" className="font-semibold underline" onClick={() => window.location.reload()}>Tải bản mới nhất</button> (bỏ thay đổi đang nhập).</Notice>}

      {occurrence && !log && (
        <Notice tone="info">
          Các hiệp được điền sẵn từ buổi {label(occurrence.startAt, zone)} trong lịch. Nhập số liệu thực tế, bỏ hiệp chưa làm rồi lưu; buổi sẽ được đánh dấu đã hoàn thành.
          {prepared.limited && ` Chỉ điền ${MAX_SETS} hiệp đầu (giới hạn mỗi nhật ký).`}
        </Notice>
      )}

      {log?.poseSummary && (
        <Panel title="Kết quả AI Pose gốc" description="Số đo gốc giữ nguyên khi bạn sửa các hiệp thực tế.">
          <p className="text-sm text-muted-foreground">AI đếm được <b className="text-foreground">{log.poseSummary.repCount} rep</b> · hoàn tất {label(log.poseSummary.completedAt, zone)}.</p>
        </Panel>
      )}

      {log?.aiSummary && (
        <Panel title="Kết quả AI gốc" description="Số rep AI đếm được giữ nguyên khi bạn sửa các hiệp thực tế.">
          <p className="text-sm text-muted-foreground">AI đếm được <b className="text-foreground">{log.aiSummary.repCount} rep</b>.</p>
          <ButtonLink href={'/ket-qua-tap/' + log.id} variant="ghost" className="px-0">Xem kết quả AI</ButtonLink>
        </Panel>
      )}

      <Panel title="Các bài và hiệp" description="Mỗi hiệp cần số rep hoặc số giây. Khối lượng chỉ tính hiệp có cả rep và kg.">
        {!groups.length && <p className="text-sm text-muted-foreground">Chưa có bài nào. Tìm và thêm bài ở ô bên dưới.</p>}
        <div className="space-y-4">
          {groups.map(g => <ExerciseSets key={g.exerciseId} group={g} disabled={pending} full={setCount >= MAX_SETS}
            onPatch={(key, patch) => patchSet(g.exerciseId, key, patch)} onAdd={() => addSet(g.exerciseId)} onRemove={key => removeSet(g.exerciseId, key)}
            onRemoveAll={() => editGroups(old => old.filter(x => x.exerciseId !== g.exerciseId))} />)}
        </div>
        <ExerciseSearch disabled={pending || setCount >= MAX_SETS} onPick={addExercise} />
      </Panel>

      <Panel title="Thông tin buổi tập">
        <fieldset disabled={pending} className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1.5">
            <span className={LABEL}>Thời điểm tập</span>
            <input type="datetime-local" required className={FIELD} value={at} onChange={e => { setAt(e.target.value); touch(); }} />
            <span className="block text-[11px] text-muted-foreground">Theo múi giờ hồ sơ: {zone}</span>
          </label>
          <label className="space-y-1.5">
            <span className={LABEL}>Thời lượng cả buổi (phút)</span>
            <input type="number" min={1/60} max={240} step="any" inputMode="decimal" placeholder="Không bắt buộc" className={FIELD}
              value={duration !== undefined ? duration / 60 : ''}
              onChange={e => { const m = num(e.target.value); setDuration(m === undefined ? undefined : Math.round(m * 60)); touch(); }} />
          </label>
          <label className="space-y-1.5 sm:col-span-2">
            <span className={LABEL}>Ghi chú</span>
            <textarea maxLength={2000} className={TEXTAREA} value={notes} placeholder="Cảm nhận, điều chỉnh cho lần sau..." onChange={e => { setNotes(e.target.value); touch(); }} />
          </label>
        </fieldset>
      </Panel>

      {occurrenceId && <p className="text-xs text-muted-foreground">Gắn với <Link href={'/app/lich/buoi/' + occurrenceId} className="font-semibold text-foreground underline">buổi trong lịch</Link>. Sửa nhật ký không đổi lịch dự kiến.</p>}

      {log && (
        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
          {!confirmDelete ? (
            <Button variant="danger" disabled={pending || dirty} onClick={() => setConfirmDelete(true)} title={dirty ? 'Lưu hoặc bỏ thay đổi trước khi xóa' : undefined}><Trash2 className="size-4" />Xóa nhật ký</Button>
          ) : (
            <div role="alertdialog" aria-label="Xác nhận xóa nhật ký" className="flex flex-wrap items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/5 p-3">
              <span className="text-sm text-foreground">Xóa nhật ký này khỏi lịch sử và tiến độ?</span>
              <Button variant="danger" disabled={pending} onClick={() => void remove()}>{pending ? 'Đang xóa...' : 'Xóa'}</Button>
              <Button variant="ghost" disabled={pending} onClick={() => setConfirmDelete(false)}>Hủy</Button>
            </div>
          )}
        </div>
      )}

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 backdrop-blur">
        <div className="mx-auto flex w-full max-w-[880px] items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <span className="text-xs text-muted-foreground">
            {invalid ? 'Có hiệp chưa nhập rep hoặc số giây.' : dirty ? 'Có thay đổi chưa lưu' : log ? 'Đã lưu' : `${setCount} hiệp`}
          </span>
          <Button type="submit" variant="primary" disabled={pending || !setCount || invalid || (!!log && !dirty)}>
            {pending ? 'Đang lưu...' : log ? 'Lưu thay đổi' : 'Lưu nhật ký'}
          </Button>
        </div>
      </div>
    </form>
  );
}

const CELL = 'h-11 sm:h-10 w-full min-w-0 rounded-md border border-border bg-background px-1 text-center font-semibold tabular-nums text-base text-foreground focus:border-primary focus:outline-none';

function ExerciseSets({ group, disabled, full, onPatch, onAdd, onRemove, onRemoveAll }: {
  group: Group; disabled: boolean; full: boolean;
  onPatch: (key: string, patch: Partial<SetRow>) => void; onAdd: () => void; onRemove: (key: string) => void; onRemoveAll: () => void;
}) {
  return (
    <section className="rounded-xl border border-border bg-background/50 p-3 sm:p-4" aria-label={group.exerciseNameVi}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="font-display text-base font-bold text-foreground">{group.exerciseNameVi}</h3>
        <button type="button" disabled={disabled} onClick={onRemoveAll} className="inline-flex min-h-9 cursor-pointer items-center text-xs font-semibold text-muted-foreground hover:text-destructive">Bỏ bài</button>
      </div>
      <div className="grid grid-cols-[1.75rem_repeat(4,minmax(0,1fr))_2.25rem] items-center gap-1.5 text-xs font-semibold text-muted-foreground">
        <span>Hiệp</span><span className="text-center">Rep</span><span className="text-center">Giây</span><span className="text-center">Kg</span><span className="text-center">RPE</span><span />
        {group.sets.map((s, i) => (
          <SetFields key={s.key} index={i} row={s} disabled={disabled} name={group.exerciseNameVi} onPatch={patch => onPatch(s.key, patch)} onRemove={() => onRemove(s.key)} />
        ))}
      </div>
      <button type="button" disabled={disabled || full} onClick={onAdd} className="mt-3 inline-flex min-h-10 w-full cursor-pointer items-center justify-center gap-1 rounded-md border border-dashed border-border text-sm font-semibold text-primary-ink hover:bg-muted disabled:opacity-50">
        <Plus className="size-3.5" />Thêm hiệp
      </button>
    </section>
  );
}

function SetFields({ index, row, disabled, name, onPatch, onRemove }: { index: number; row: SetRow; disabled: boolean; name: string; onPatch: (p: Partial<SetRow>) => void; onRemove: () => void }) {
  const missing = row.repetitions === undefined && row.durationSeconds === undefined;
  const field = (key: 'repetitions' | 'durationSeconds' | 'weightKg' | 'rpe', max: number, title: string, step?: string) => (
    <input type="number" min={key === 'weightKg' ? 0 : 1} max={max} step={step} inputMode="decimal" disabled={disabled} aria-label={`${name} hiệp ${index + 1}: ${title}`}
      className={cn(CELL, missing && (key === 'repetitions' || key === 'durationSeconds') && 'border-destructive/60')}
      value={row[key] ?? ''} onChange={e => onPatch({ [key]: num(e.target.value) })} />
  );
  return (
    <>
      <span className="text-center tabular-nums text-sm text-foreground">{index + 1}</span>
      {field('repetitions', 500, 'số rep')}
      {field('durationSeconds', 14400, 'số giây')}
      {field('weightKg', 1000, 'kg', 'any')}
      {field('rpe', 10, 'RPE')}
      <button type="button" disabled={disabled} onClick={onRemove} aria-label={`Bỏ hiệp ${index + 1} của ${name}`} className="grid h-11 cursor-pointer place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-destructive sm:h-10">
        <X className="size-4" />
      </button>
    </>
  );
}

type Choice = { id: string; nameVi: string };

/** Search the Catalog and add an exercise (or one more set of it) to the log. */
function ExerciseSearch({ disabled, onPick }: { disabled: boolean; onPick: (c: Choice) => void }) {
  const [draft, setDraft] = useState(''), [query, setQuery] = useState('');
  const [items, setItems] = useState<Choice[]>(), [error, setError] = useState<unknown>();
  useEffect(() => {
    const t = setTimeout(() => setQuery(draft.trim()), 300);
    return () => clearTimeout(t);
  }, [draft]);
  useEffect(() => {
    const c = new AbortController();
    setError(undefined);
    const q = new URLSearchParams({ limit: '12' });
    if (query) q.set('q', query);
    workout<Page<Choice>>('exercises?' + q, { signal: c.signal }).then(r => { if (!c.signal.aborted) setItems(r.data.items); }).catch(e => { if (!c.signal.aborted) setError(e); });
    return () => c.abort();
  }, [query]);
  return (
    <div className="space-y-2 border-t border-border pt-4">
      <label className="relative block">
        <span className="sr-only">Tìm bài tập để thêm</span>
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <input className={cn(FIELD, 'pl-9')} placeholder="Tìm bài để thêm (vd: squat, đẩy ngực)" maxLength={100} value={draft}
          onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); setQuery(draft.trim()); } }} />
      </label>
      {!!error && <Feedback error={error} />}
      {!items && !error && <p className="text-xs text-muted-foreground">Đang tải bài tập...</p>}
      {items && !items.length && <p className="text-xs text-muted-foreground">Không tìm thấy bài phù hợp.</p>}
      {items && !!items.length && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Kết quả tìm bài">
          {items.map(item => (
            <li key={item.id}>
              <button type="button" disabled={disabled} onClick={() => onPick(item)} aria-label={'Thêm ' + item.nameVi}
                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-border bg-card px-3 text-xs font-semibold text-foreground hover:border-primary disabled:opacity-50">
                <Plus className="size-3.5" />{item.nameVi}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function LogEditor({ id, occurrenceId, zone, now, saved }: { id?: string; occurrenceId?: string; zone: string; now: string; saved?: boolean }) {
  if (id) return <ExistingLog id={id} zone={zone} now={now} saved={saved} />;
  if (occurrenceId) return <ScheduledLog id={occurrenceId} zone={zone} now={now} />;
  return <Editor zone={zone} now={now} />;
}

function ExistingLog({ id, zone, now, saved }: { id: string; zone: string; now: string; saved?: boolean }) {
  const { data, etag, error, retry } = useResource<Log>('progress/logs/' + id);
  if (error) return <Feedback error={error} retry={retry} />;
  if (!data) return <Loading>Đang tải nhật ký...</Loading>;
  return <Editor key={id + ':' + data.version} initial={data} initialEtag={etag} zone={zone} now={now} saved={saved} />;
}

function ScheduledLog({ id, zone, now }: { id: string; zone: string; now: string }) {
  const { data, error, retry } = useResource<Occurrence>('workout-occurrences/' + id);
  if (error) return <Feedback error={error} retry={retry} />;
  if (!data) return <Loading>Đang tải buổi trong lịch...</Loading>;
  return <Editor occurrence={data} zone={zone} now={now} />;
}
