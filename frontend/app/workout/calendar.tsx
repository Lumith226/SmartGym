'use client';

import Link from 'next/link';
import { useRef, useState, type FormEvent } from 'react';
import { Temporal } from '@js-temporal/polyfill';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Dumbbell,
  List,
  Plus,
  RefreshCw,
  X,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import {
  workout,
  WorkoutError,
  type Occurrence,
  type Page,
  type Plan,
  type Rule,
  type RuleInput,
} from './api';
import { Confirm, Feedback, useCreateKey, useResource, useUnsaved } from './shared';
import { addDays, label, localInstant, localValue, preview, range, todayIn, validZone } from './time';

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
      recurrence: 'WEEKLY',
      timeZone: zone,
      startDate: date,
      startLocalTime: '18:00',
      durationMinutes: 60,
      weekdays: [1, 3, 5],
    },
  );
  const [dirty, setDirty] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>();
  const [saved, setSaved] = useState('');
  const [currentEtag, setCurrentEtag] = useState(etag);
  const [cursor, setCursor] = useState('');
  const plans = useResource<Page<Plan>>('workout-plans?limit=100' + (cursor ? '&cursor=' + cursor : ''));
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
      setSaved(rule ? 'Đã cập nhật lịch.' : 'Đã tạo lịch.');
      onSaved();
    } catch (err) {
      setError(err);
    } finally {
      active.current = false;
      setPending(false);
    }
  }

  return (
    <section className="rounded-xl border border-[#fcc100]/45 bg-card p-5 shadow-xs sm:p-6">
      <div className="flex items-start justify-between gap-3 border-b border-border pb-4">
        <div>
          <h2 className="text-base font-bold text-foreground">
            {rule ? 'Chỉnh sửa lịch tập' : 'Tạo lịch tập mới'}
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {rule
              ? 'Thay đổi sẽ áp dụng cho các buổi sắp tới chưa bắt đầu.'
              : 'Chọn buổi tập đã lưu, ngày giờ và tần suất lặp trong tuần.'}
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
            <span className="block text-muted-foreground">Chương trình / Buổi tập *</span>
            <select
              required
              value={body.planId}
              onChange={e => change({ planId: e.target.value })}
              className="h-10 w-full rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground focus:border-[#fcc100] focus:outline-none"
            >
              <option value="">-- Chọn buổi tập --</option>
              {body.planId && !plans.data?.items.some(p => p.id === body.planId) && (
                <option value={body.planId}>Chương trình đã chọn</option>
              )}
              {plans.data?.items.map(plan => (
                <option key={plan.id} value={plan.id}>
                  {plan.name}
                </option>
              ))}
            </select>
            {plans.data && !plans.data.items.length && (
              <span className="block pt-1 text-[11px] font-normal text-muted-foreground">
                Chưa có buổi tập nào. Hãy vào{' '}
                <Link href="/ke-hoach-tap" className="font-semibold text-[#856000] underline dark:text-[#fcc100]">
                  Kế hoạch tập
                </Link>{' '}
                bấm &ldquo;Áp dụng cả tuần&rdquo; để tạo nhanh.
              </span>
            )}
          </label>

          <label className="space-y-1.5 text-xs font-semibold">
            <span className="block text-muted-foreground">Kiểu lặp</span>
            <select
              aria-label="Kiểu lịch"
              value={body.recurrence}
              onChange={e =>
                change({
                  recurrence: e.target.value as RuleInput['recurrence'],
                  weekdays: body.weekdays?.length ? body.weekdays : [1, 3, 5],
                })
              }
              className="h-10 w-full rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground focus:border-[#fcc100] focus:outline-none"
            >
              <option value="WEEKLY">Lặp hằng tuần</option>
              <option value="ONCE">Chỉ một lần</option>
            </select>
          </label>

          <label className="space-y-1.5 text-xs font-semibold">
            <span className="block text-muted-foreground">Giờ tập</span>
            <input
              required
              aria-label="Giờ bắt đầu địa phương"
              type="time"
              value={body.startLocalTime}
              onChange={e => change({ startLocalTime: e.target.value })}
              className="h-10 w-full rounded-md border border-border bg-background px-3 font-mono text-xs text-foreground focus:border-[#fcc100] focus:outline-none"
            />
          </label>

          <label className="space-y-1.5 text-xs font-semibold">
            <span className="block text-muted-foreground">Ngày bắt đầu</span>
            <input
              required
              type="date"
              value={body.startDate}
              onChange={e => change({ startDate: e.target.value })}
              className="h-10 w-full rounded-md border border-border bg-background px-3 font-mono text-xs text-foreground focus:border-[#fcc100] focus:outline-none"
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
              className="h-10 w-full rounded-md border border-border bg-background px-3 font-mono text-xs text-foreground focus:border-[#fcc100] focus:outline-none"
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
                className="h-10 w-full rounded-md border border-border bg-background px-3 font-mono text-xs text-foreground focus:border-[#fcc100] focus:outline-none"
              />
            </label>
          )}
        </fieldset>

        {!!plans.error && <Feedback error={plans.error} retry={plans.retry} />}
        {plans.data?.nextCursor && (
          <button
            type="button"
            onClick={() => setCursor(plans.data!.nextCursor!)}
            className="text-xs font-semibold text-[#856000] underline dark:text-[#fcc100]"
          >
            Tải thêm buổi tập...
          </button>
        )}

        {body.recurrence === 'WEEKLY' && (
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-muted-foreground">Lặp vào các thứ</span>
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
                      'h-9 min-w-[44px] cursor-pointer rounded-md border px-3 font-mono text-xs font-bold transition-colors',
                      activeDay
                        ? 'border-[#fcc100] bg-[#fcc100] text-black'
                        : 'border-border bg-background text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {short}
                  </button>
                  </span>
                );
              })}
            </div>
          </div>
        )}

        <div className="rounded-lg border border-border bg-muted/30 px-4 py-3 text-xs">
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
                  className="rounded border border-border bg-background px-2.5 py-1 font-mono text-[11px] text-foreground"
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
            className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-md bg-[#fcc100] px-5 text-xs font-bold text-black transition-colors hover:bg-[#ffd429] disabled:opacity-50"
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
        <Link href="/app/lich" className="text-xs font-semibold text-[#856000] underline dark:text-[#fcc100]">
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
      <div className="rounded-xl border border-dashed border-border bg-card/60 p-6 text-center text-xs text-muted-foreground">
        Bạn chưa có lịch lặp định kỳ nào. Hãy bấm <strong>&ldquo;+ Tạo lịch mới&rdquo;</strong> ở trên hoặc dùng <strong>&ldquo;Áp dụng cả tuần&rdquo;</strong> trong Kế hoạch tập.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {data.items.map(rule => (
          <div
            key={rule.id}
            className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-card p-4 shadow-xs"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="rounded bg-[#fcc100]/15 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#856000] dark:text-[#fcc100]">
                  {rule.recurrence === 'WEEKLY' ? 'Hằng tuần' : 'Một lần'}
                </span>
                <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-foreground">
                  <Clock size={12} className="text-muted-foreground" />
                  {rule.startLocalTime} · {rule.durationMinutes}p
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                Từ <strong className="text-foreground">{rule.startDate}</strong>
                {rule.endDate ? ` đến ${rule.endDate}` : ''}
              </p>
              {rule.recurrence === 'WEEKLY' && rule.weekdays?.length ? (
                <div className="flex flex-wrap gap-1">
                  {rule.weekdays.map(w => (
                    <span
                      key={w}
                      className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] font-semibold text-foreground"
                    >
                      {WEEKDAYS_SHORT[w - 1] ?? w}
                    </span>
                  ))}
                </div>
              ) : null}

              {rule.projectionConflicts?.length > 0 && (
                <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-2.5 text-[11px] text-amber-800 dark:text-amber-300">
                  <p className="font-semibold">Buổi chưa tạo do trùng giờ:</p>
                  <ul className="mt-1 list-disc pl-4">
                    {rule.projectionConflicts.slice(0, 2).map(conflict => (
                      <li key={conflict.localDate}>{label(conflict.startAt, zone)}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3 text-xs">
              <div className="flex items-center gap-3 font-semibold">
                <Link
                  href={'/app/lich?' + new URLSearchParams({ scheduleId: rule.id, zone })}
                  className="text-[#856000] no-underline hover:underline dark:text-[#fcc100]"
                >
                  Chỉnh sửa
                </Link>
                <Link
                  href={'/app/chuong-trinh/' + rule.planId}
                  className="text-muted-foreground no-underline hover:text-foreground"
                >
                  Xem bài
                </Link>
              </div>
              <Confirm
                label="Hủy lịch"
                description="Hủy tất cả buổi chưa bắt đầu của lịch này? Buổi đã tập và nhật ký vẫn được giữ."
                onConfirm={async () => {
                  await workout('workout-schedules/' + rule.id, {
                    method: 'DELETE',
                    match: '"v' + rule.version + '"',
                  });
                  retry();
                  onSaved();
                }}
              />
            </div>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-4 text-xs font-semibold">
        {data.nextCursor && (
          <Link href={'/app/lich?' + new URLSearchParams({ zone, scheduleCursor: data.nextCursor })} className="underline">
            Trang lịch tiếp →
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
  const [showCreateForm, setShowCreateForm] = useState(() => Boolean(planId));
  const win = range(date, zone);
  const params = new URLSearchParams({ ...win, limit: '100' });
  if (cursor) params.set('cursor', cursor);
  const { data, error, retry } = useResource<Page<Occurrence>>('workout-occurrences?' + params);

  const todayIso = todayIn(zone);
  const endDateIso = addDays(date, 6);
  const startFmt = formatDayHeader(date);
  const endFmt = formatDayHeader(endDateIso);

  const destination = (targetDate: string, viewOverride = view) =>
    '/app/lich?' + new URLSearchParams({ date: targetDate, zone, view: viewOverride });
  const saved = () => {
    setRevision(x => x + 1);
    retry();
  };

  const renderOccurrenceCard = (item: Occurrence) => {
    const canceled = item.status === 'CANCELED';
    return (
      <Link
        key={item.id}
        href={'/app/lich/buoi/' + item.id}
        className={cn(
          'group block rounded-lg border p-3 text-left no-underline transition-all',
          canceled
            ? 'border-border/60 bg-muted/30 opacity-70 hover:opacity-100'
            : 'border-border bg-card hover:border-[#fcc100] hover:shadow-xs',
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-xs font-bold text-foreground group-hover:text-[#856000] dark:group-hover:text-[#fcc100]">
            {formatTimeRange(item.startAt, item.endAt, zone)}
          </span>
          <span
            className={cn(
              'rounded px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase',
              canceled
                ? 'bg-muted text-muted-foreground'
                : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
            )}
          >
            {canceled ? 'Đã hủy' : 'Đã lên lịch'}
          </span>
        </div>
        <p className="mt-1 text-[10px] text-muted-foreground">{zone}</p>
        <p className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
          <Dumbbell size={12} className="shrink-0 text-[#fcc100]" />
          <span>{item.plannedExercises.length} bài tập</span>
        </p>
      </Link>
    );
  };

  return (
    <div className="space-y-8">
      {/* ─── TOP CALENDAR TOOLBAR ─── */}
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={destination(addDays(date, -7))}
            aria-label="Tuần trước"
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-border bg-background text-foreground no-underline hover:bg-muted"
          >
            <ChevronLeft size={16} />
          </Link>
          <Link
            href={destination(todayIso)}
            className="inline-flex h-9 items-center rounded-md border border-border bg-background px-3 text-xs font-semibold text-foreground no-underline hover:bg-muted"
          >
            Hôm nay
          </Link>
          <Link
            href={destination(addDays(date, 7))}
            aria-label="Tuần sau"
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-border bg-background text-foreground no-underline hover:bg-muted"
          >
            <ChevronRight size={16} />
          </Link>

          <span className="ml-1 font-mono text-sm font-bold text-foreground">
            {startFmt.dayMonth} – {endFmt.dayMonth}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md border border-border bg-muted/50 p-0.5 text-xs font-semibold">
            <Link
              href={destination(date, 'week')}
              aria-current={view === 'week' ? 'page' : undefined}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded px-3 no-underline transition-colors',
                view === 'week' ? 'bg-[#fcc100] text-black font-bold' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <CalendarDays size={13} />
              <span>Theo tuần</span>
            </Link>
            <Link
              href={destination(date, 'agenda')}
              aria-current={view === 'agenda' ? 'page' : undefined}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded px-3 no-underline transition-colors',
                view === 'agenda' ? 'bg-[#fcc100] text-black font-bold' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <List size={13} />
              <span>Danh sách</span>
            </Link>
          </div>

          <button
            type="button"
            onClick={saved}
            title="Làm mới lịch"
            aria-label="Làm mới lịch"
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-md border border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <RefreshCw size={14} />
          </button>

          {!scheduleId && (
            <button
              type="button"
              onClick={() => setShowCreateForm(v => !v)}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md bg-[#fcc100] px-3.5 text-xs font-bold text-black hover:bg-[#ffd429]"
            >
              <Plus size={14} />
              <span>{showCreateForm ? 'Ẩn form' : 'Tạo lịch mới'}</span>
            </button>
          )}
        </div>
      </div>

      {/* ─── CREATE / EDIT RULE FORM (COLLAPSIBLE OR WHEN EDITING) ─── */}
      {scheduleId ? (
        <EditRule key={scheduleId} id={scheduleId} zone={zone} date={date} onSaved={saved} />
      ) : showCreateForm ? (
        <RuleForm
          zone={zone}
          date={date}
          planId={planId}
          onSaved={() => {
            saved();
          }}
          onCancel={() => setShowCreateForm(false)}
        />
      ) : null}

      {/* ─── WEEKLY GRID OR AGENDA LIST ─── */}
      <section aria-label="Các buổi tập trong tuần" className="space-y-3">
        {!!error ? (
          <Feedback error={error} retry={retry} />
        ) : !data ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-7">
            {Array.from({ length: 7 }).map((_, i) => (
              <div key={i} className="h-36 animate-pulse rounded-xl border border-border bg-muted/40" />
            ))}
          </div>
        ) : view === 'week' ? (
          <ul role="list" aria-label="Danh sách buổi tập" className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-7">
            {Array.from({ length: 7 }, (_, i) => addDays(date, i)).map(day => {
              const { weekday, dayMonth } = formatDayHeader(day);
              const isToday = day === todayIso;
              const dayItems = data.items.filter(item => localValue(item.startAt, zone).slice(0, 10) === day);
              return (
                <li
                  role="listitem"
                  key={day}
                  className={cn(
                    'flex min-h-[170px] flex-col rounded-xl border bg-card/60 p-3',
                    isToday ? 'border-[#fcc100] bg-[#fcc100]/5' : 'border-border',
                  )}
                >
                  <div className="mb-2.5 flex items-center justify-between border-b border-border/60 pb-2">
                    <div>
                      <span className="block text-xs font-bold text-foreground">{weekday}</span>
                      <span className="font-mono text-[11px] text-muted-foreground">{dayMonth}</span>
                    </div>
                    {isToday && (
                      <span className="rounded bg-[#fcc100] px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-black">
                        Hôm nay
                      </span>
                    )}
                  </div>

                  {dayItems.length === 0 ? (
                    <div className="flex flex-1 items-center justify-center text-[11px] text-muted-foreground">
                      Trống
                    </div>
                  ) : (
                    <div className="space-y-2">{dayItems.map(renderOccurrenceCard)}</div>
                  )}
                </li>
              );
            })}
          </ul>
        ) : data.items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-card p-8 text-center text-xs text-muted-foreground">
            Chưa có buổi tập nào trong khoảng {startFmt.dayMonth} – {endFmt.dayMonth}.
          </div>
        ) : (
          <ul role="list" aria-label="Danh sách buổi tập" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {data.items.map(item => {
              const iso = localValue(item.startAt, zone).slice(0, 10);
              const fmt = formatDayHeader(iso);
              return (
                <li role="listitem" key={item.id} className="space-y-1">
                  <span className="font-mono text-[11px] font-bold text-muted-foreground">
                    {fmt.weekday} · {fmt.dayMonth}
                  </span>
                  {renderOccurrenceCard(item)}
                </li>
              );
            })}
          </ul>
        )}

        {(data?.nextCursor || cursor) && (
          <div className="flex items-center gap-4 text-xs font-semibold">
            {data?.nextCursor && (
              <Link href={destination(date) + '&cursor=' + data.nextCursor} className="underline">
                Xem thêm buổi tập →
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

      {/* ─── ACTIVE RECURRING SCHEDULES ─── */}
      <section aria-label="Lịch định kỳ đang hoạt động" className="space-y-4">
        <div className="flex items-baseline justify-between">
          <div>
            <h2 className="text-lg font-bold tracking-tight text-foreground">Lịch định kỳ đang hoạt động</h2>
            <p className="text-xs text-muted-foreground">
              Các quy tắc tự động tạo buổi tập hằng tuần hoặc một lần trong tài khoản của bạn.
            </p>
          </div>
        </div>
        <RuleList key={revision} zone={zone} cursor={scheduleCursor} onSaved={saved} />
      </section>
    </div>
  );
}
