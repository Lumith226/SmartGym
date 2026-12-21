'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Temporal } from '@js-temporal/polyfill';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Dumbbell,
  LayoutGrid,
  List,
  Plus,
  RefreshCw,
  X,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import {
  workout,
  occurrenceStatus,
  WorkoutError,
  type Occurrence,
  type Page,
  type Plan,
  type Rule,
  type RuleInput,
} from './api';
import { MonthGrid, type EventLook } from './calendar-views';
import { Confirm, Feedback, useCreateKey, useResource, useUnsaved } from './shared';
import { addDays, label, localInstant, localValue, preview, range, todayIn, validZone } from './time';
import { Dropdown } from '../../components/ui/dropdown-select';
import { toast } from '../../lib/toast';

/** "2026-12-06" → "06/12/2026", as dates read in Vietnamese. */
const dmy = (date: string) => date.split('-').reverse().join('/');

/** "Program — T2: Day" → program and day parts; plans outside a program keep their whole name as the day. */
export function splitPlanName(name?: string): { program?: string; day: string } {
  if (!name) return { day: 'Buổi tập' };
  const at = name.indexOf(' — ');
  return at > 0 ? { program: name.slice(0, at), day: name.slice(at + 3) } : { day: name };
}
const missed = (item: Occurrence) => item.status === 'SCHEDULED' && !item.session && new Date(item.endAt).getTime() < Date.now();
const statusTone = (item: Occurrence) => item.status === 'CANCELED' ? 'bg-muted text-muted-foreground'
  : ['COMPLETED', 'PARTIALLY_COMPLETED'].includes(item.session?.status ?? '') ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
  : ['STARTED', 'PAUSED'].includes(item.session?.status ?? '') ? 'bg-sky-500/15 text-sky-700 dark:text-sky-400'
  : missed(item) ? 'bg-destructive/10 text-destructive'
  : 'bg-primary/15 text-primary-ink dark:text-primary-ink';

const WEEKDAYS_SHORT = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const WEEKDAYS_FULL = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ Nhật'];
const WEEKDAYS_LABEL = ['Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy', 'Chủ nhật'];

function formatDayHeader(isoDate: string): { weekday: string; dayMonth: string } {
  try {
    const d = Temporal.PlainDate.from(isoDate);
    return {
      weekday: WEEKDAYS_FULL[d.dayOfWeek - 1] ?? isoDate,
      dayMonth: `${String(d.day).padStart(2, '0')}/${String(d.month).padStart(2, '0')}`,
    };
  } catch {
    return { weekday: isoDate, dayMonth: '' };
  }
}

function formatTimeRange(startAt: string, endAt: string, zone: string): string {
  const s = localValue(startAt, zone).slice(11, 16);
  const e = localValue(endAt, zone).slice(11, 16);
  return `${s} – ${e}`;
}

function RuleForm({
  rule,
  etag,
  zone,
  date,
  planId,
  onSaved,
  onCancel,
}: {
  rule?: Rule;
  etag?: string | null;
  zone: string;
  date: string;
  planId?: string;
  onSaved: () => void;
  onCancel?: () => void;
}) {
  const [body, setBody] = useState<RuleInput>(
    rule ?? {
      planId: planId ?? '',
      recurrence: 'ONCE',
      timeZone: zone,
      startDate: date,
      startLocalTime: '18:00',
      durationMinutes: 60,
      weekdays: [],
    },
  );
  const [dirty, setDirty] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>();
  const [saved, setSaved] = useState('');
  const [currentEtag, setCurrentEtag] = useState(etag);
  const [cursor, setCursor] = useState('');
  const plans = useResource<Page<Plan>>('workout-plans?limit=100' + (cursor ? '&cursor=' + cursor : ''));
  const [availablePlans,setAvailablePlans]=useState<Plan[]>([]);
  useEffect(()=>{const items=plans.data?.items;if(items)setAvailablePlans(old=>[...new Map([...old,...items].map(p=>[p.id,p])).values()]);},[plans.data]);
  const active = useRef(false);
  const createKey = useCreateKey();
  useUnsaved(dirty);

  const change = (value: Partial<RuleInput>) => {
    setBody(old => ({ ...old, ...value }));
    setDirty(true);
    setSaved('');
  };

  const previews: string[] = [];
  let previewError = '';
  try {
    if (body.startDate && body.startLocalTime && validZone(body.timeZone)) {
      const start = Temporal.PlainDate.from(body.startDate);
      const today = Temporal.Now.zonedDateTimeISO(body.timeZone).toPlainDate();
      const first = Temporal.PlainDate.compare(start, today) > 0 ? start : today;
      for (let i = 0; i < 35 && previews.length < 3; i++) {
        const current = first.add({ days: i });
        if (body.endDate && current.toString() > body.endDate) break;
        if (body.recurrence === 'ONCE' ? !current.equals(start) : !body.weekdays?.includes(current.dayOfWeek)) continue;
        if (
          Temporal.Instant.compare(
            localInstant(current.toString() + 'T' + body.startLocalTime, body.timeZone),
            Temporal.Now.instant(),
          ) > 0
        ) {
          previews.push(preview(current.toString(), body.startLocalTime, body.timeZone, body.durationMinutes));
        }
      }
    } else {
      previewError = 'Chọn ngày và giờ bắt đầu hợp lệ để xem trước.';
    }
  } catch {
    previewError = 'Kiểm tra lại ngày, giờ đã nhập.';
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (active.current) return;
    if (!validZone(body.timeZone)) {
      setError(new WorkoutError(422, 'INVALID_SCHEDULE'));
      return;
    }
    active.current = true;
    setPending(true);
    setError(undefined);
    setSaved('');
    try {
      const input: RuleInput = {
        planId: body.planId,
        recurrence: body.recurrence,
        timeZone: body.timeZone,
        startDate: body.startDate,
        startLocalTime: body.startLocalTime,
        durationMinutes: body.durationMinutes,
        ...(body.recurrence === 'WEEKLY'
          ? { weekdays: body.weekdays ?? [], ...(body.endDate ? { endDate: body.endDate } : {}) }
          : {}),
      };
      const result = await workout<Rule>('workout-schedules' + (rule ? '/' + rule.id : ''), {
        method: rule ? 'PUT' : 'POST',
        body: input,
        match: currentEtag ?? undefined,
        key: rule ? undefined : createKey(input),
      });
      setCurrentEtag(result.etag);
      setDirty(false);
      setSaved(rule ? 'Đã cập nhật lịch.' : 'Đã tạo lịch.'); toast.success(rule ? 'Đã cập nhật lịch.' : 'Đã tạo lịch.');
      onSaved();
    } catch (err) {
      setError(err);
    } finally {
      active.current = false;
      setPending(false);
    }
  }

  return (
    <section id="tao-lich-tap" className="scroll-mt-24 rounded-lg border border-border bg-card p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3 border-b border-border pb-4">
        <div>
          <h2 className="text-base font-bold text-foreground">
            {rule ? 'Chỉnh sửa lịch tập' : 'Tạo lịch tập mới'}
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {rule
              ? 'Thay đổi sẽ áp dụng cho các buổi sắp tới chưa bắt đầu.'
              : 'Chọn buổi tập và giờ bắt đầu.'}
          </p>
        </div>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            aria-label="Đóng"
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X size={16} />
          </button>
        )}
      </div>

      {!!error && (
        <div className="mt-4">
          <Feedback error={error} />
        </div>
      )}
      {saved && (
        <p
          role="status"
          className="mt-4 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
        >
          {saved}
        </p>
      )}

      <form className="mt-5 space-y-4" aria-label="Quy tắc lịch tập" onSubmit={save}>
        <fieldset disabled={pending || rule?.status === 'CANCELED'} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="space-y-1.5 text-xs font-semibold sm:col-span-2 lg:col-span-1">
            <span className="block text-muted-foreground">Kế hoạch / Buổi tập *</span>
            <Dropdown required value={body.planId} onValueChange={v => change({ planId: v })} placeholder="-- Chọn buổi tập --"
              options={[{ value: '', label: '-- Chọn buổi tập --' }, ...(body.planId && !availablePlans.some(p => p.id === body.planId) ? [{ value: body.planId, label: 'Kế hoạch đã chọn' }] : []), ...availablePlans.map(plan => ({ value: plan.id, label: plan.name }))]} />
            {plans.data && !plans.data.items.length && (
              <span className="block pt-1 text-[12px] font-normal text-muted-foreground">
                Bạn cần một buổi tập đã lưu.{' '}
                <Link href="/ke-hoach-tap/tu-tao" className="font-semibold text-primary-ink underline dark:text-primary-ink">
                  Tạo kế hoạch tập
                </Link>
              </span>
            )}
          </label>

          <label className="space-y-1.5 text-xs font-semibold">
            <span className="block text-muted-foreground">Kiểu lặp</span>
            <Dropdown ariaLabel="Kiểu lịch" value={body.recurrence} onValueChange={v => change({ recurrence: v as RuleInput['recurrence'], weekdays: body.weekdays ?? [] })}
              options={[{ value: 'WEEKLY', label: 'Lặp hằng tuần' }, { value: 'ONCE', label: 'Chỉ một lần' }]} />
          </label>

          <label className="space-y-1.5 text-xs font-semibold">
            <span className="block text-muted-foreground">Giờ tập</span>
            <input
              required
              aria-label="Giờ bắt đầu địa phương"
              type="time"
              value={body.startLocalTime}
              onChange={e => change({ startLocalTime: e.target.value })}
              className="h-10 w-full rounded-md border border-border bg-background px-3 tabular-nums text-xs text-foreground focus:border-primary focus:outline-none"
            />
          </label>

          <label className="space-y-1.5 text-xs font-semibold">
            <span className="block text-muted-foreground">Ngày bắt đầu</span>
            <input
              required
              type="date"
              value={body.startDate}
              onChange={e => change({ startDate: e.target.value })}
              className="h-10 w-full rounded-md border border-border bg-background px-3 tabular-nums text-xs text-foreground focus:border-primary focus:outline-none"
            />
          </label>

          <label className="space-y-1.5 text-xs font-semibold">
            <span className="block text-muted-foreground">Thời lượng (phút)</span>
            <input
              aria-label="Thời lượng buổi (phút)"
              type="number"
              required
              min={5}
              max={240}
              value={body.durationMinutes}
              onChange={e => change({ durationMinutes: Number(e.target.value) })}
              className="h-10 w-full rounded-md border border-border bg-background px-3 tabular-nums text-xs text-foreground focus:border-primary focus:outline-none"
            />
          </label>

          {body.recurrence === 'WEEKLY' && (
            <label className="space-y-1.5 text-xs font-semibold">
              <span className="block text-muted-foreground">Ngày kết thúc (tùy chọn)</span>
              <input
                type="date"
                min={body.startDate}
                value={body.endDate ?? ''}
                onChange={e => change({ endDate: e.target.value || undefined })}
                className="h-10 w-full rounded-md border border-border bg-background px-3 tabular-nums text-xs text-foreground focus:border-primary focus:outline-none"
              />
            </label>
          )}
        </fieldset>

        {!!plans.error && <Feedback error={plans.error} retry={plans.retry} />}
        {plans.data?.nextCursor && (
          <button
            type="button"
            onClick={() => setCursor(plans.data!.nextCursor!)}
            className="text-xs font-semibold text-primary-ink underline dark:text-primary-ink"
          >
            Tải thêm buổi tập...
          </button>
        )}

        {body.recurrence === 'WEEKLY' && (
          <fieldset disabled={pending || rule?.status === 'CANCELED'} className="space-y-2">
            <legend className="text-xs font-semibold text-muted-foreground">Lặp vào các thứ</legend>
            <div className="flex flex-wrap gap-2">
              {WEEKDAYS_SHORT.map((short, index) => {
                const dayNum = index + 1;
                const activeDay = body.weekdays?.includes(dayNum) ?? false;
                return (
                  <span key={short} className="relative inline-flex items-center">
                  <input
                    key={short}
                    type="checkbox"
                    id={`weekday-${dayNum}`}
                    aria-label={WEEKDAYS_LABEL[index]}
                    checked={activeDay}
                    onChange={() =>
                      change({
                        weekdays: activeDay
                          ? (body.weekdays ?? []).filter(d => d !== dayNum)
                          : [...(body.weekdays ?? []), dayNum].sort(),
                      })
                    }
                    className="absolute size-1 opacity-0" />
                  <button
                    type="button"
                    aria-label={`${WEEKDAYS_LABEL[index]} (nút)`}
                    aria-pressed={activeDay}
                    onClick={() => document.getElementById(`weekday-${dayNum}`)?.click()}
                    className={cn(
                      'h-9 min-w-[44px] cursor-pointer rounded-md border px-3 tabular-nums text-xs font-bold transition-colors',
                      activeDay
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-background text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {short}
                  </button>
                  </span>
                );
              })}
            </div>
          </fieldset>
        )}

        <div className="rounded-md border border-border bg-muted/30 px-4 py-3 text-xs">
          <span className="font-semibold text-foreground">Xem trước các buổi sắp tới:</span>
          {previewError ? (
            <p className="mt-1 text-muted-foreground">{previewError}</p>
          ) : previews.length === 0 ? (
            <p className="mt-1 text-muted-foreground">Không có buổi nào phù hợp trong 35 ngày tới.</p>
          ) : (
            <ul className="mt-1.5 flex flex-wrap gap-2">
              {previews.map(p => (
                <li
                  key={p}
                  className="rounded border border-border bg-background px-2.5 py-1 tabular-nums text-[12px] text-foreground"
                >
                  {p}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex h-10 cursor-pointer items-center rounded-md border border-border bg-background px-4 text-xs font-semibold text-foreground hover:bg-muted"
            >
              Đóng
            </button>
          )}
          <button
            type="submit"
            disabled={pending || rule?.status === 'CANCELED' || (body.recurrence === 'WEEKLY' && !body.weekdays?.length)}
            className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-md bg-primary px-5 text-xs font-bold text-primary-foreground transition-colors hover:bg-primary/85 disabled:opacity-50"
          >
            {pending ? 'Đang lưu…' : rule ? 'Lưu quy tắc' : 'Tạo lịch'}
          </button>
        </div>
      </form>
    </section>
  );
}

function EditRule({ id, zone, date, onSaved }: { id: string; zone: string; date: string; onSaved: () => void }) {
  const { data, etag, error, retry } = useResource<Rule>('workout-schedules/' + id);
  if (error) return <Feedback error={error} retry={retry} />;
  if (!data) {
    return (
      <div className="rounded-xl border border-border bg-card p-6 text-xs text-muted-foreground" role="status">
        Đang tải thông tin lịch…
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <Link href="/app/lich" className="text-xs font-semibold text-primary-ink underline dark:text-primary-ink">
          ← Quay lại lịch
        </Link>
        <Confirm
          label="Tải lại bản mới nhất"
          description="Bỏ thay đổi đang nhập và tải phiên bản mới nhất?"
          onConfirm={async () => retry()}
        />
      </div>
      <RuleForm key={id + ':' + data.version} rule={data} etag={etag} zone={zone} date={date} onSaved={onSaved} />
    </div>
  );
}

/** Next local date (today included, unless its time has passed) a weekly rule runs, or null when it has ended. */
function nextRun(rule: Rule, zone: string): string | null {
  if (rule.recurrence !== 'WEEKLY' || !rule.weekdays?.length) return null;
  const now = Temporal.Now.zonedDateTimeISO(zone);
  const todayIso = now.toPlainDate().toString();
  for (let i = 0; i < 400; i += 1) {
    const day = addDays(todayIso, i);
    if (day < rule.startDate) continue;
    if (rule.endDate && day > rule.endDate) return null;
    if (!rule.weekdays.includes(Temporal.PlainDate.from(day).dayOfWeek)) continue;
    if (i === 0 && rule.startLocalTime <= now.toPlainTime().toString().slice(0, 5)) continue;
    return day;
  }
  return null;
}

function RuleList({ zone, cursor, onSaved }: { zone: string; cursor?: string; onSaved: () => void }) {
  const { data, error, retry } = useResource<Page<Rule>>(
    'workout-schedules?limit=20' + (cursor ? '&cursor=' + cursor : ''),
  );
  if (error) return <Feedback error={error} retry={retry} />;
  if (!data) {
    return (
      <div className="rounded-xl border border-border bg-card p-6 text-xs text-muted-foreground" role="status">
        Đang tải các lịch định kỳ…
      </div>
    );
  }
  if (!data.items.length) {
    return (
      <p className="px-4 py-3 text-sm text-muted-foreground">Chưa có lịch định kỳ.</p>
    );
  }

  // One block per weekly program (or plan), its days ordered by weekday then time.
  const groups = new Map<string, Rule[]>();
  for (const rule of data.items) {
    const key = splitPlanName(rule.planName).program ?? rule.planName ?? 'Buổi tập đã lưu';
    groups.set(key, [...(groups.get(key) ?? []), rule]);
  }
  const order = (r: Rule) => (r.weekdays?.[0] ?? 8) * 10000 + Number(r.startLocalTime.replace(':', ''));
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {[...groups].map(([program, rules]) => (
          <section key={program} aria-label={program} className="rounded-xl border border-border bg-card shadow-xs">
            <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border/60 px-4 py-3">
              <h3 className="text-sm font-bold text-foreground">{program}</h3>
              <span className="flex items-center gap-3 text-[12px] text-muted-foreground">
                {rules.length} buổi mỗi tuần
                {rules.some(r => splitPlanName(r.planName).program) && (
                  <Link href="/ke-hoach-tap/cua-toi" className="font-semibold text-primary-ink no-underline hover:underline dark:text-primary-ink">Sửa trong kế hoạch</Link>
                )}
              </span>
            </header>
            <ul className="m-0 list-none divide-y divide-border/60 p-0">
              {[...rules].sort((a, b) => order(a) - order(b)).map(rule => (
                <li key={rule.id} className="space-y-2 px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-primary/15 px-1.5 py-0.5 tabular-nums text-[12px] font-bold text-primary-ink dark:text-primary-ink">
                      {rule.recurrence === 'WEEKLY' ? (rule.weekdays ?? []).map(w => WEEKDAYS_SHORT[w - 1] ?? w).join(', ') : 'Một lần'}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">{splitPlanName(rule.planName).day.replace(/^(T[2-7]|CN): /, '')}</span>
                    <span className="inline-flex items-center gap-1 tabular-nums text-xs font-bold text-foreground">
                      <Clock size={12} className="text-muted-foreground" />{rule.startLocalTime} · {rule.durationMinutes} phút
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-muted-foreground">{(() => {
                      const next = nextRun(rule, zone);
                      const tail = rule.endDate ? ` · kết thúc ${dmy(rule.endDate)}` : '';
                      if (rule.recurrence !== 'WEEKLY') return `Từ ${dmy(rule.startDate)}${tail}`;
                      return next ? `Buổi kế tiếp: ${WEEKDAYS_FULL[Temporal.PlainDate.from(next).dayOfWeek - 1]} ${dmy(next).slice(0, 5)}${tail}` : `Đã kết thúc${tail}`;
                    })()}</span>
                    <span className="flex items-center gap-3 font-semibold">
                      {!splitPlanName(rule.planName).program && (
                        <Link href={'/app/lich?' + new URLSearchParams({ scheduleId: rule.id })} className="text-primary-ink no-underline hover:underline dark:text-primary-ink">Chỉnh sửa</Link>
                      )}
                      <Link href={'/ke-hoach-tap/buoi/' + rule.planId} className="text-muted-foreground no-underline hover:text-foreground">Xem bài</Link>
                      {!splitPlanName(rule.planName).program && (
                      <Confirm
                        label="Hủy lịch"
                        description="Hủy tất cả buổi chưa bắt đầu của lịch này? Buổi đã tập và kết quả tập vẫn được giữ."
                        onConfirm={async () => {
                          await workout('workout-schedules/' + rule.id, { method: 'DELETE', match: '"v' + rule.version + '"' });
                          toast.success('Đã hủy lịch.');
                          retry();
                          onSaved();
                        }}
                      />
                      )}
                    </span>
                  </div>
                  {rule.projectionConflicts?.length > 0 && (
                    <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-2.5 text-[12px] text-amber-800 dark:text-amber-300">
                      <p className="font-semibold">Buổi chưa tạo do trùng giờ:</p>
                      <ul className="mt-1 list-disc pl-4">
                        {rule.projectionConflicts.slice(0, 2).map(conflict => (
                          <li key={conflict.localDate}>{label(conflict.startAt, zone)}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <div className="flex items-center gap-4 px-4 pb-3 text-xs font-semibold">
        {data.nextCursor && (
          <Link href={'/app/lich?' + new URLSearchParams({ scheduleCursor: data.nextCursor })} className="underline">
            Trang lịch tiếp
          </Link>
        )}
        {cursor && (
          <Link href="/app/lich" className="text-muted-foreground underline">
            Về trang đầu
          </Link>
        )}
      </div>
    </div>
  );
}

export function Calendar({
  zone,
  date,
  view,
  cursor,
  scheduleCursor,
  planId,
  scheduleId,
}: {
  zone: string;
  date: string;
  view: string;
  cursor?: string;
  scheduleCursor?: string;
  planId?: string;
  scheduleId?: string;
}) {
  const [revision, setRevision] = useState(0);
  const [createDate, setCreateDate] = useState<string | null>(() => planId ? date : null);
  const showCreateForm = createDate !== null;
  function pickDate(day: string) {
    setCreateDate(day);
    requestAnimationFrame(() => document.getElementById('tao-lich-tap')?.scrollIntoView({ block: 'nearest' }));
  }
  const weekStart = addDays(date, 1 - Temporal.PlainDate.from(date).dayOfWeek);
  const monthStart = date.slice(0, 7) + '-01';
  const monthFirst = addDays(monthStart, 1 - Temporal.PlainDate.from(monthStart).dayOfWeek);
  const monthWeeks = Math.ceil((Temporal.PlainDate.from(monthStart).dayOfWeek - 1 + Temporal.PlainDate.from(monthStart).daysInMonth) / 7);
  const span = view === 'agenda' ? 14 : view === 'month' ? monthWeeks * 7 : 7;
  const first = view === 'agenda' ? date : view === 'month' ? monthFirst : weekStart;
  // The Workout API serves at most 35 days per request: a six-week month is fetched in two parts.
  const part = Math.min(span, 35);
  const win = { from: localInstant(first + 'T00:00', zone).toString(), to: localInstant(addDays(first, part) + 'T00:00', zone).toString() };
  const params = new URLSearchParams({ ...win, limit: '100' });
  if (cursor) params.set('cursor', cursor);
  const { data, error, retry } = useResource<Page<Occurrence>>('workout-occurrences?' + params);
  const tail = span > part
    ? 'workout-occurrences?' + new URLSearchParams({ from: win.to, to: localInstant(addDays(first, span) + 'T00:00', zone).toString(), limit: '100' })
    : '';
  const more = useResource<Page<Occurrence>>(tail);
  const emptyNow = !!data && view === 'week' && !(data.items ?? []).some(i => i.status !== 'CANCELED');
  const upcomingPath = useMemo(() => {
    if (!emptyNow) return '';
    const start = Math.floor(Date.now() / 60000) * 60000;
    return 'workout-occurrences?' + new URLSearchParams({ from: new Date(start).toISOString(), to: new Date(start + 34 * 86400000).toISOString(), limit: '5' });
  }, [emptyNow]);
  const upcoming = useResource<Page<Occurrence>>(upcomingPath);
  const nextItem = upcoming.data?.items.find(i => i.status === 'SCHEDULED');

  const todayIso = todayIn(zone);
  const itemsByDay = new Map<string, Occurrence[]>();
  const items = [...(data?.items ?? []), ...(more.data?.items ?? [])].filter(item => item.status !== 'CANCELED');
  for (const item of items) {
    const day = localValue(item.startAt, zone).slice(0, 10);
    const items = itemsByDay.get(day);
    if (items) items.push(item);
    else itemsByDay.set(day, [item]);
  }
  const endDateIso = addDays(first, span - 1);
  const startFmt = formatDayHeader(first);
  const endFmt = formatDayHeader(endDateIso);

  const monthStep = (n: number) => Temporal.PlainDate.from(monthStart).add({ months: n }).toString();
  const prevHref = view === 'month' ? monthStep(-1) : addDays(first, -span);
  const nextHref = view === 'month' ? monthStep(1) : addDays(first, span);
  const describe = (item: Occurrence): EventLook => ({
    title: splitPlanName(item.planName).day.replace(/^(T[2-7]|CN): /, ''),
    tone: missed(item) ? 'border-destructive/40 bg-destructive/10 text-destructive' : statusTone(item) + ' border-transparent',
    status: missed(item) ? 'Đã bỏ lỡ' : occurrenceStatus(item),
    today: item.status === 'SCHEDULED' && !item.session && localValue(item.startAt, zone).slice(0, 10) === todayIso && !missed(item),
  });
  const weekHref = (day: string) => '/app/lich?' + new URLSearchParams({ date: day, view: 'week' });

  const destination = (targetDate: string, viewOverride = view) =>
    '/app/lich?' + new URLSearchParams({ date: targetDate, view: viewOverride });
  const saved = () => {
    setRevision(x => x + 1);
    retry();
  };

  const renderRow = (item: Occurrence) => {
    const names = splitPlanName(item.planName);
    const look = describe(item);
    const minutes = Math.round((Date.parse(item.endAt) - Date.parse(item.startAt)) / 60000);
    const logged = ['COMPLETED', 'PARTIALLY_COMPLETED', 'SKIPPED'].includes(item.session?.status ?? '');
    return (
      <Link key={item.id} href={'/app/lich/buoi/' + item.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 text-foreground no-underline hover:bg-muted/50">
        <span className="min-w-0 flex-1 basis-64">
          <span className="block font-display text-2xl leading-tight font-bold break-words uppercase sm:text-3xl">{look.title}</span>
          <span className="block text-sm text-muted-foreground tabular-nums">
            {formatTimeRange(item.startAt, item.endAt, zone)} · {minutes} phút · {item.plannedExercises.length} bài{names.program && ` · ${names.program}`}
          </span>
        </span>
        <span className="flex w-full shrink-0 flex-wrap items-center justify-between gap-2 sm:w-auto sm:flex-col sm:items-end sm:gap-1.5">
          <span className={cn('px-2 py-0.5 text-xs font-semibold', statusTone(item))}>{look.status}</span>
          <span className={cn('border px-3 py-1.5 font-display text-lg leading-none uppercase', look.today ? 'border-primary bg-primary text-primary-foreground' : 'border-border')}>
            {look.today ? 'Tập hôm nay' : logged ? 'Xem kết quả' : 'Xem buổi tập'}
          </span>
        </span>
      </Link>
    );
  };

  const renderOccurrenceCard = (item: Occurrence) => {
    const canceled = item.status === 'CANCELED';
    const names = splitPlanName(item.planName);
    return (
      <Link
        key={item.id}
        href={'/app/lich/buoi/' + item.id}
        className={cn(
          'group block rounded-lg border p-3 text-left no-underline transition-all',
          canceled
            ? 'border-border/60 bg-muted/30 opacity-70 hover:opacity-100'
            : 'border-border bg-card hover:border-primary hover:shadow-xs',
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="tabular-nums text-xs font-bold text-foreground group-hover:text-primary-ink dark:group-hover:text-primary">
            {formatTimeRange(item.startAt, item.endAt, zone)}
          </span>
          <span
            className={cn('rounded px-1.5 py-0.5 text-[12px] font-semibold', statusTone(item))}
          >
            {missed(item) ? 'Đã bỏ lỡ' : occurrenceStatus(item)}
          </span>
        </div>
        <p className="mt-1.5 break-words text-sm font-semibold leading-snug text-foreground">{names.day}</p>
        {names.program && <p className="mt-0.5 truncate text-xs text-muted-foreground" title={names.program}>{names.program}</p>}
        <p className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
          <Dumbbell size={12} className="shrink-0 text-primary" />
          <span>{item.plannedExercises.length} bài tập</span>
        </p>
        {item.status === 'SCHEDULED' && !item.session && localValue(item.startAt, zone).slice(0, 10) === todayIso && !missed(item) && (
          <span className="mt-2 inline-flex items-center gap-1 rounded-md bg-primary px-2 py-1 text-[12px] font-bold text-primary-foreground">Tập hôm nay →</span>
        )}
      </Link>
    );
  };

  const VIEWS = [['week', 'Theo tuần', CalendarDays], ['month', 'Theo tháng', LayoutGrid], ['agenda', 'Danh sách', List]] as const;
  const SIDE = 'flex items-center gap-2 py-2 text-sm no-underline';
  const done = items.filter(item => ['COMPLETED', 'PARTIALLY_COMPLETED'].includes(item.session?.status ?? '')).length;

  return (
    <div>
      <header className="border border-b-0 border-border bg-muted px-4 pt-3">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3">
          <div>
        <h1 className="text-2xl font-bold text-foreground">Lịch tập</h1>
        <h2 className="mt-1 font-display text-xl text-foreground tabular-nums">
          {view === 'month' ? `Tháng ${Number(monthStart.slice(5, 7))}/${monthStart.slice(0, 4)}` : `${startFmt.dayMonth} – ${endFmt.dayMonth}`}
        </h2>
        <p className="text-sm text-muted-foreground">{data ? <><b className="text-foreground tabular-nums">{items.length}</b> buổi · <b className="text-foreground tabular-nums">{done}</b> đã tập</> : 'Đang tải…'}</p>
        </div>
          <div className="grid w-full grid-cols-[2.5rem_1fr_2.5rem] gap-1 sm:w-64">
          <Link href={destination(prevHref)} aria-label="Tuần trước" className="inline-flex h-10 items-center justify-center border border-border bg-card text-foreground no-underline hover:border-foreground"><ChevronLeft size={16} /></Link>
          <Link href={'/app/lich?' + new URLSearchParams({ view })} className="inline-flex h-10 items-center justify-center border border-border bg-card text-foreground no-underline hover:border-foreground font-display text-lg uppercase">Hôm nay</Link>
          <Link href={destination(nextHref)} aria-label="Tuần sau" className="inline-flex h-10 items-center justify-center border border-border bg-card text-foreground no-underline hover:border-foreground"><ChevronRight size={16} /></Link>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-6 border-t border-border">
        <nav aria-label="Kiểu xem" className="flex flex-wrap gap-x-5">
          {VIEWS.map(([key, label, Icon]) => (
            <Link key={key} href={destination(date, key)} aria-current={view === key ? 'page' : undefined}
              className={cn(SIDE, view === key ? 'font-bold text-primary-ink' : 'text-foreground hover:text-primary-ink')}>
              <Icon size={15} aria-hidden="true" /><span>{label}</span>
            </Link>
          ))}
        </nav>
        <div className="flex flex-wrap gap-x-5">
          <button type="button" onClick={saved} className={cn(SIDE, 'cursor-pointer text-foreground hover:text-primary-ink')}><RefreshCw size={15} aria-hidden="true" />Làm mới lịch</button>
          <Link href="/ke-hoach-tap/cua-toi" className={cn(SIDE, 'text-foreground hover:text-primary-ink')}><Dumbbell size={15} aria-hidden="true" />Kế hoạch của tôi</Link>
        </div>
        </div>
      </header>

      <div className="min-w-0 border border-border bg-card">
        {/* ─── CREATE / EDIT RULE FORM (COLLAPSIBLE OR WHEN EDITING) ─── */}
        {(scheduleId || createDate !== null) && (
          <div className="border-b border-border bg-muted/25 p-3 sm:p-4">
            {scheduleId ? (
              <EditRule key={scheduleId} id={scheduleId} zone={zone} date={date} onSaved={saved} />
            ) : createDate !== null ? (
              <RuleForm key={createDate} zone={zone} date={createDate} planId={planId}
                onSaved={saved} onCancel={() => setCreateDate(null)} />
            ) : null}
          </div>
        )}

        {/* ─── WEEKLY GRID OR AGENDA LIST ─── */}
        <section aria-label="Các buổi tập trong tuần" className="space-y-3">
          {!!(error ?? more.error) ? (
            <Feedback error={error ?? more.error} retry={() => { retry(); more.retry(); }} />
          ) : !data || (tail && !more.data) ? (
            <div className="grid grid-cols-1 gap-2 md:grid-cols-7">
              {Array.from({ length: 7 }).map((_, i) => (
                <div key={i} className="h-12 animate-pulse rounded-lg md:h-36 border border-border bg-muted/40" />
              ))}
            </div>
          ) : view === 'week' ? (
            <div role="region" aria-label="Lịch theo tuần">
            {items.length > 0 && <ul role="list" aria-label="Danh sách buổi tập" className="divide-y divide-border">
              {Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)).map((day, index) => {
                const { dayMonth } = formatDayHeader(day);
                const isToday = day === todayIso;
                const dayItems = itemsByDay.get(day) ?? [];
                return (
                  <li role="listitem" key={day} className={cn('grid grid-cols-[4.5rem_minmax(0,1fr)] sm:grid-cols-[6.5rem_minmax(0,1fr)]', isToday && 'shadow-[inset_4px_0_0_#db2626]')}>
                    <div className={cn('flex flex-col items-center justify-center bg-muted py-2 text-center', isToday && 'text-primary-ink')}>
                      <span className="font-display text-2xl leading-tight font-bold uppercase">{WEEKDAYS_SHORT[index]}</span>
                      <span className="text-sm text-muted-foreground tabular-nums">{dayMonth}</span>
                      {isToday && <span className="text-xs font-bold">Hôm nay</span>}
                    </div>
                    <div className="min-w-0 divide-y divide-border">
                      {dayItems.length ? dayItems.map(renderRow) : <p className="px-4 py-3 text-sm text-muted-foreground">Ngày nghỉ</p>}
                    </div>
                  </li>
                );
              })}
            </ul>}
            {!items.length && (
              <div className="flex min-h-52 flex-col items-center justify-center gap-3 border-t border-border bg-muted/15 px-5 py-8 text-center">
                <CalendarDays size={25} className="text-muted-foreground" aria-hidden="true" />
                <div className="space-y-1">
                  <h3 className="text-base font-semibold text-foreground">Tuần này chưa có buổi tập</h3>
                  <p className="text-sm text-muted-foreground">Chọn một ngày trên lịch hoặc xếp các buổi từ kế hoạch đã lưu.</p>
                </div>
                <div className="flex flex-wrap justify-center gap-2">
                  {nextItem && (
                    <Link href={weekHref(localValue(nextItem.startAt, zone).slice(0, 10))} className="inline-flex min-h-9 items-center rounded-md bg-primary px-3 text-sm font-bold text-primary-foreground no-underline hover:bg-primary/85">
                      Đến buổi gần nhất · {formatDayHeader(localValue(nextItem.startAt, zone).slice(0, 10)).weekday} {formatDayHeader(localValue(nextItem.startAt, zone).slice(0, 10)).dayMonth}
                    </Link>
                  )}
                  <Link href="/ke-hoach-tap/cua-toi" className="inline-flex min-h-9 items-center rounded-md border border-border bg-card px-3 text-sm font-semibold text-foreground no-underline hover:bg-muted">
                    Xem kế hoạch của tôi
                  </Link>
                </div>
              </div>
            )}
            </div>
          ) : view === 'month' ? (
            <MonthGrid days={Array.from({ length: span }, (_, i) => addDays(monthFirst, i))} month={monthStart.slice(0, 7)} byDay={itemsByDay} zone={zone} todayIso={todayIso} describe={describe} dayHref={weekHref} />
          ) : items.length === 0 ? (
            <div className="px-4 py-6 text-sm text-muted-foreground">
              Chưa có buổi tập nào trong khoảng {startFmt.dayMonth} – {endFmt.dayMonth}.
            </div>
          ) : (
            <ul role="list" aria-label="Danh sách buổi tập" className="bg-card">
              {items.map(item => {
                const iso = localValue(item.startAt, zone).slice(0, 10);
                const fmt = formatDayHeader(iso);
                return (
                  <li role="listitem" key={item.id} className="grid gap-2 border-b border-border p-3 last:border-b-0 sm:grid-cols-[8rem_minmax(0,1fr)] sm:items-center">
                    <span className="tabular-nums text-xs font-bold text-muted-foreground">
                      {fmt.weekday} · {fmt.dayMonth}
                    </span>
                    {renderOccurrenceCard(item)}
                  </li>
                );
              })}
            </ul>
          )}

          {(data?.nextCursor || cursor) && (
            <div className="flex items-center gap-4 px-4 pb-3 text-xs font-semibold">
              {data?.nextCursor && (
                <Link href={destination(date) + '&cursor=' + data.nextCursor} className="underline">
                  Xem thêm buổi tập
                </Link>
              )}
              {cursor && (
                <Link href={destination(date)} className="text-muted-foreground underline">
                  Về trang đầu
                </Link>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
