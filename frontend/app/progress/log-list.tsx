'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CalendarCheck2,
  Camera,
  CheckCircle2,
  ChevronRight,
  Clock,
  Dumbbell,
  FileVideo,
  Layers,
  PenLine,
  Repeat,
  Search,
  Trophy,
  X,
} from 'lucide-react';
import { workout, type Page } from '../workout/api';
import { Feedback } from '../workout/shared';
import { addDays, localInstant, todayIn } from '../workout/time';
import { Badge, Button, ButtonLink, EmptyState, Loading } from '../../components/ui/page-kit';
import { Input } from '../../components/ui/input';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from '../../components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '../../components/ui/tabs';
import { FORM_LABEL } from '../ket-qua-tap/result-format';
import {
  SOURCE,
  dateBadgeParts,
  dayTimeLabel,
  durationLabel,
  exerciseBreakdown,
  extractPrs,
  formatNumber,
  logTotals,
  monthGroupLabel,
  sessionTitle,
  userNotes,
} from './log-format';
import type { Log } from './types';

type Period = 'today' | 'week' | 'month' | '7' | '30' | '90' | '365' | 'all' | 'custom';

const PERIOD_LABELS: Record<Period, string> = {
  today: 'Hôm nay',
  week: 'Tuần này',
  month: 'Tháng này',
  '7': '7 ngày qua',
  '30': '30 ngày qua',
  '90': '90 ngày qua',
  '365': '1 năm qua',
  all: 'Tất cả thời gian',
  custom: 'Tùy chọn ngày...',
};

type SourceFilter = 'ALL' | 'AI' | 'REGULAR';
const SOURCE_FILTERS: { id: SourceFilter; label: string }[] = [
  { id: 'ALL', label: 'Tất cả' },
  { id: 'AI', label: 'Tập với AI' },
  { id: 'REGULAR', label: 'Tập thường' },
];

function matchesSource(log: Log, filter: SourceFilter): boolean {
  if (filter === 'ALL') return true;
  const isAi = log.source === 'AI' || log.source === 'POSE';
  return filter === 'AI' ? isAi : !isAi;
}

/** Start of current ISO week (Monday) for a YYYY-MM-DD date string. */
function startOfWeek(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Sun..6=Sat
  const offset = dow === 0 ? -6 : 1 - dow;
  return addDays(ymd, offset);
}

/** Compute [fromYmd, toExclusiveYmd] for the chosen period, or null for all-time. */
function computeDateBounds(
  period: Period,
  today: string,
  customFrom: string,
  customTo: string,
): { from: string; to: string } | null {
  if (period === 'all') return null;
  if (period === 'today') return { from: today, to: addDays(today, 1) };
  if (period === 'week') return { from: startOfWeek(today), to: addDays(today, 1) };
  if (period === 'month') return { from: today.slice(0, 8) + '01', to: addDays(today, 1) };
  if (period === 'custom') {
    const start = customFrom || addDays(today, -29);
    const end = customTo || today;
    const [a, b] = start <= end ? [start, end] : [end, start];
    return { from: a, to: addDays(b, 1) };
  }
  return { from: addDays(today, 1 - Number(period)), to: addDays(today, 1) };
}

/** Workout logs in a unified KPI strip + shadcn controls & Strava/Hevy-style activity table. */
export function LogList({ zone, initialPeriod = '30' }: { zone: string; initialPeriod?: Period }) {
  const router = useRouter();
  const initialToday = todayIn(zone);
  const [period, setPeriod] = useState<Period>(initialPeriod);
  const [customFrom, setCustomFrom] = useState<string>(() => addDays(initialToday, -29));
  const [customTo, setCustomTo] = useState<string>(() => initialToday);
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('ALL');
  const [search, setSearch] = useState('');
  const [items, setItems] = useState<Log[]>();
  const [next, setNext] = useState<string>();
  const [error, setError] = useState<unknown>();
  const [loadingMore, setLoadingMore] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const query = (cursor?: string) => {
    const today = todayIn(zone);
    const q = new URLSearchParams({ limit: '20' });
    const bounds = computeDateBounds(period, today, customFrom, customTo);
    if (bounds) {
      q.set('from', localInstant(bounds.from + 'T00:00', zone).toString());
      q.set('to', localInstant(bounds.to + 'T00:00', zone).toString());
    }
    if (cursor) q.set('cursor', cursor);
    return 'progress/logs?' + q;
  };

  useEffect(() => {
    const c = new AbortController();
    setItems(undefined);
    setError(undefined);
    setNext(undefined);
    workout<Page<Log>>(query(), { signal: c.signal })
      .then(r => {
        if (!c.signal.aborted) {
          setItems(r.data.items);
          setNext(r.data.nextCursor ?? undefined);
        }
      })
      .catch(e => {
        if (!c.signal.aborted) setError(e);
      });
    return () => c.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period, customFrom, customTo, zone, attempt]);

  async function more() {
    if (!next || loadingMore) return;
    setLoadingMore(true);
    try {
      const r = await workout<Page<Log>>(query(next));
      setItems(old => [...(old ?? []), ...r.data.items]);
      setNext(r.data.nextCursor ?? undefined);
    } catch (e) {
      setError(e);
    } finally {
      setLoadingMore(false);
    }
  }

  const loaded = useMemo(() => items ?? [], [items]);

  const sourceCounts = useMemo(() => {
    const counts: Record<SourceFilter, number> = { ALL: loaded.length, AI: 0, REGULAR: 0 };
    for (const log of loaded) {
      if (log.source === 'AI' || log.source === 'POSE') counts.AI += 1;
      else counts.REGULAR += 1;
    }
    return counts;
  }, [loaded]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return loaded.filter(log => {
      if (!matchesSource(log, sourceFilter)) return false;
      if (!q) return true;
      const title = (sessionTitle(log.notes) ?? '').toLowerCase();
      const note = userNotes(log.notes).toLowerCase();
      const exMatch = log.sets.some(s => s.exerciseNameVi.toLowerCase().includes(q));
      const aiFeedback = (log.aiSummary?.feedbackVi ?? '').toLowerCase();
      const aiLabels = (log.aiSummary?.labels ?? []).some(l => l.nameVi.toLowerCase().includes(q));
      return title.includes(q) || note.includes(q) || exMatch || aiFeedback.includes(q) || aiLabels;
    });
  }, [loaded, sourceFilter, search]);

  const totals = useMemo(() => {
    return filtered.reduce(
      (sum, log) => {
        const t = logTotals(log);
        return {
          sets: sum.sets + t.sets,
          reps: sum.reps + t.reps,
          volume: sum.volume + t.volumeKg,
          duration: sum.duration + (log.durationSeconds ?? log.aiSummary?.activeSeconds ?? 0),
        };
      },
      { sets: 0, reps: 0, volume: 0, duration: 0 },
    );
  }, [filtered]);

  const grouped = useMemo(() => {
    const groups: { month: string; logs: Log[] }[] = [];
    for (const log of filtered) {
      const month = monthGroupLabel(log.performedAt, zone);
      const last = groups[groups.length - 1];
      if (last && last.month === month) last.logs.push(log);
      else groups.push({ month, logs: [log] });
    }
    return groups;
  }, [filtered, zone]);

  const hasActiveFilter = sourceFilter !== 'ALL' || search.trim().length > 0;
  const avgSets = filtered.length ? Math.round((totals.sets / filtered.length) * 10) / 10 : 0;
  const periodHint =
    period === 'custom' ? `${customFrom} → ${customTo}` : PERIOD_LABELS[period].toLowerCase();

  return (
    <div className="space-y-5">
      {/* Unified KPI Strip */}
      {items && (
        <div className="grid grid-cols-2 divide-y divide-border overflow-hidden rounded-xl border border-border bg-card lg:grid-cols-4 lg:divide-x lg:divide-y-0">
          <KpiCell
            icon={<CalendarCheck2 size={16} />}
            iconTone="text-amber-600 dark:text-[#fcc100]"
            label="Buổi đã tập"
            value={formatNumber(filtered.length)}
            hint={
              hasActiveFilter
                ? `trên ${formatNumber(loaded.length)} buổi`
                : next
                  ? 'còn thêm bên dưới'
                  : periodHint
            }
          />
          <KpiCell
            icon={<Layers size={16} />}
            iconTone="text-sky-600 dark:text-sky-400"
            label="Tổng hiệp"
            value={formatNumber(totals.sets)}
            hint={filtered.length ? `TB ${formatNumber(avgSets)} hiệp/buổi` : undefined}
          />
          <KpiCell
            icon={<Repeat size={16} />}
            iconTone="text-emerald-600 dark:text-emerald-400"
            label="Tổng rep"
            value={formatNumber(totals.reps)}
            hint={totals.duration ? durationLabel(totals.duration) : undefined}
          />
          <KpiCell
            icon={totals.volume ? <Dumbbell size={16} /> : <Clock size={16} />}
            iconTone="text-violet-600 dark:text-violet-400"
            label={totals.volume ? 'Tổng khối lượng' : 'Thời gian tập'}
            value={
              totals.volume
                ? formatNumber(Math.round(totals.volume))
                : totals.duration
                  ? durationLabel(totals.duration)
                  : '—'
            }
            unit={totals.volume ? 'kg' : undefined}
            hint={totals.volume ? 'Các hiệp có tạ' : 'Không dùng tạ'}
          />
        </div>
      )}

      {/* Single-Row shadcn Controls */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Tabs
          value={sourceFilter}
          onValueChange={v => setSourceFilter(v as SourceFilter)}
          className="w-auto"
        >
          <TabsList className="h-9 rounded-lg bg-muted/70 p-1" aria-label="Lọc theo nguồn buổi tập">
            {SOURCE_FILTERS.map(f => {
              const count = sourceCounts[f.id];
              return (
                <TabsTrigger key={f.id} value={f.id} className="gap-1.5 rounded-md px-3 text-xs">
                  <span>{f.label}</span>
                  {items && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums leading-none ${
                        count === 0 ? 'opacity-50' : 'bg-muted text-muted-foreground'
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </TabsTrigger>
              );
            })}
          </TabsList>
        </Tabs>

        <div className="flex flex-wrap items-center gap-2">
          {/* shadcn Select for Time Period */}
          <Select value={period} onValueChange={v => setPeriod(v as Period)}>
            <SelectTrigger
              aria-label="Khoảng thời gian"
              className="h-9 w-[175px] rounded-lg border-border bg-card text-xs font-semibold"
            >
              <div className="flex min-w-0 items-center gap-2">
                <Calendar size={14} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                <SelectValue placeholder="Chọn thời gian" />
              </div>
            </SelectTrigger>
            <SelectContent align="end" className="w-[200px]">
              <SelectGroup>
                <SelectLabel>Theo lịch</SelectLabel>
                <SelectItem value="today">{PERIOD_LABELS.today}</SelectItem>
                <SelectItem value="week">{PERIOD_LABELS.week}</SelectItem>
                <SelectItem value="month">{PERIOD_LABELS.month}</SelectItem>
              </SelectGroup>
              <SelectSeparator />
              <SelectGroup>
                <SelectLabel>Khoảng gần đây</SelectLabel>
                <SelectItem value="7">{PERIOD_LABELS['7']}</SelectItem>
                <SelectItem value="30">{PERIOD_LABELS['30']}</SelectItem>
                <SelectItem value="90">{PERIOD_LABELS['90']}</SelectItem>
                <SelectItem value="365">{PERIOD_LABELS['365']}</SelectItem>
              </SelectGroup>
              <SelectSeparator />
              <SelectGroup>
                <SelectItem value="all">{PERIOD_LABELS.all}</SelectItem>
                <SelectItem value="custom">{PERIOD_LABELS.custom}</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>

          {/* Custom date range inputs when user picks "Tùy chọn ngày..." */}
          {period === 'custom' && (
            <div className="flex items-center gap-1.5">
              <Input
                type="date"
                value={customFrom}
                max={customTo || initialToday}
                onChange={e => setCustomFrom(e.target.value)}
                aria-label="Từ ngày"
                className="h-9 w-[136px] rounded-lg bg-card px-2.5 text-xs tabular-nums"
              />
              <span className="text-xs text-muted-foreground">–</span>
              <Input
                type="date"
                value={customTo}
                min={customFrom}
                max={initialToday}
                onChange={e => setCustomTo(e.target.value)}
                aria-label="Đến ngày"
                className="h-9 w-[136px] rounded-lg bg-card px-2.5 text-xs tabular-nums"
              />
            </div>
          )}

          {/* shadcn Input for Search */}
          <div className="relative flex-1 sm:w-56 sm:flex-none">
            <Search
              size={14}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Tìm bài tập, lỗi kỹ thuật..."
              aria-label="Tìm kiếm kết quả tập"
              className="h-9 rounded-lg bg-card pl-8 pr-7 text-xs"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Xóa từ khóa"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
              >
                <X size={13} />
              </button>
            )}
          </div>
        </div>
      </div>

      {!!error && <Feedback error={error} retry={() => setAttempt(x => x + 1)} />}
      {!items && !error && <Loading>Đang tải kết quả tập...</Loading>}

      {items && (
        <>
          {!loaded.length ? (
            <EmptyState
              title="Chưa có buổi tập nào"
              action={
                <ButtonLink href="/ke-hoach-tap" variant="primary">
                  Bắt đầu tập
                </ButtonLink>
              }
            >
              Hoàn thành một buổi tập để xem lịch sử tại đây.
            </EmptyState>
          ) : !filtered.length ? (
            <div className="rounded-xl border border-dashed border-border bg-card p-8 text-center">
              <p className="text-sm font-semibold text-foreground">Không tìm thấy buổi tập phù hợp</p>
              <div className="mt-3">
                <Button
                  onClick={() => {
                    setSourceFilter('ALL');
                    setSearch('');
                  }}
                >
                  Đặt lại bộ lọc
                </Button>
              </div>
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-border bg-card">
              {/* Desktop shadcn Table */}
              <div className="hidden md:block">
                <Table aria-label="Danh sách kết quả tập">
                  <TableHeader>
                    <TableRow className="bg-muted/35 hover:bg-muted/35">
                      <TableHead className="w-36 px-4 text-[11px] font-bold uppercase tracking-wider">
                        Ngày &amp; giờ
                      </TableHead>
                      <TableHead className="px-4 text-[11px] font-bold uppercase tracking-wider">
                        Buổi tập
                      </TableHead>
                      <TableHead className="w-32 px-4 text-[11px] font-bold uppercase tracking-wider">
                        Nguồn
                      </TableHead>
                      <TableHead className="w-40 px-4 text-[11px] font-bold uppercase tracking-wider">
                        Kết quả
                      </TableHead>
                      <TableHead className="w-28 px-4 text-[11px] font-bold uppercase tracking-wider">
                        Thời lượng
                      </TableHead>
                      <TableHead className="w-60 px-4 text-[11px] font-bold uppercase tracking-wider">
                        Đánh giá kỹ thuật
                      </TableHead>
                      <TableHead className="w-10 px-3">
                        <span className="sr-only">Chi tiết</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {grouped.map(group => (
                      <Fragment key={group.month}>
                        <TableRow className="bg-muted/20 hover:bg-muted/20">
                          <TableCell colSpan={7} className="px-4 py-2">
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                                {group.month}
                              </span>
                              <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold tabular-nums text-muted-foreground">
                                {group.logs.length} buổi
                              </span>
                            </div>
                          </TableCell>
                        </TableRow>
                        {group.logs.map(log => (
                          <DesktopLogRow
                            key={log.id}
                            log={log}
                            zone={zone}
                            onOpen={() => router.push('/ket-qua-tap/' + log.id)}
                          />
                        ))}
                      </Fragment>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {/* Mobile Compact List */}
              <div className="divide-y divide-border md:hidden" aria-label="Danh sách kết quả tập">
                {grouped.map(group => (
                  <div key={group.month}>
                    <div className="flex items-center gap-2 bg-muted/30 px-4 py-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                        {group.month}
                      </span>
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold tabular-nums text-muted-foreground">
                        {group.logs.length}
                      </span>
                    </div>
                    <ul className="divide-y divide-border/70">
                      {group.logs.map(log => (
                        <MobileLogRow key={log.id} log={log} zone={zone} />
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          )}

          {next && (
            <div className="flex justify-center pt-1">
              <Button onClick={() => void more()} disabled={loadingMore}>
                {loadingMore ? 'Đang tải...' : 'Xem thêm buổi cũ hơn'}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function KpiCell({
  icon,
  iconTone,
  label,
  value,
  unit,
  hint,
}: {
  icon: React.ReactNode;
  iconTone: string;
  label: string;
  value: string;
  unit?: string;
  hint?: string;
}) {
  return (
    <div className="p-4 sm:px-5">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
        <span className={iconTone} aria-hidden="true">
          {icon}
        </span>
        <span>{label}</span>
      </div>
      <div className="mt-1.5 flex items-baseline gap-1.5">
        <span className="text-2xl font-extrabold tracking-tight tabular-nums text-foreground">{value}</span>
        {unit && <span className="text-xs font-semibold text-muted-foreground">{unit}</span>}
      </div>
      {hint && <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

function getRowData(log: Log, zone: string) {
  const t = logTotals(log);
  const source = SOURCE[log.source];
  const title = sessionTitle(log.notes);
  const notes = userNotes(log.notes);
  const prs = extractPrs(log.notes);
  const breakdown = exerciseBreakdown(log);
  const badge = dateBadgeParts(log.performedAt, zone);
  const fullDay = dayTimeLabel(log.performedAt, zone);
  const dateOnly = fullDay.split(', ')[1]?.split(' · ')[0] ?? '';
  const duration = durationLabel(log.durationSeconds ?? log.aiSummary?.activeSeconds);
  const isAi = log.source === 'AI' || log.source === 'POSE';
  const aiForm = log.aiSummary ? FORM_LABEL[log.aiSummary.formStatus] : undefined;
  const aiErrors = log.aiSummary?.labels?.filter(l => l.kind === 'error') ?? [];

  const displayTitle =
    title ||
    (breakdown.length === 1
      ? breakdown[0].name
      : breakdown.length > 1
        ? `${breakdown[0].name} & ${breakdown.length - 1} bài khác`
        : 'Buổi tập đã ghi');

  const subtitle =
    breakdown.length > 1
      ? breakdown.slice(0, 3).map(e => `${e.name} ×${e.sets}`).join(' · ') +
        (breakdown.length > 3 ? ` +${breakdown.length - 3}` : '')
      : notes || undefined;

  const SourceIcon = isAi
    ? log.aiSummary?.source === 'VIDEO'
      ? FileVideo
      : Camera
    : log.source === 'OCCURRENCE'
      ? CalendarCheck2
      : PenLine;

  return { t, source, prs, badge, dateOnly, duration, isAi, aiForm, aiErrors, displayTitle, subtitle, SourceIcon };
}

function DesktopLogRow({ log, zone, onOpen }: { log: Log; zone: string; onOpen: () => void }) {
  const { t, source, prs, badge, dateOnly, duration, aiForm, aiErrors, displayTitle, subtitle, SourceIcon } =
    getRowData(log, zone);

  return (
    <TableRow onClick={onOpen} className="group cursor-pointer">
      <TableCell className="whitespace-nowrap px-4 py-3.5">
        <div className="font-semibold tabular-nums text-foreground">{dateOnly}</div>
        <div className="text-xs tabular-nums text-muted-foreground">
          {badge.weekday} · {badge.time}
        </div>
      </TableCell>

      <TableCell className="px-4 py-3.5">
        <div className="flex items-center gap-2">
          <Link
            href={'/ket-qua-tap/' + log.id}
            onClick={e => e.stopPropagation()}
            className="font-bold text-foreground no-underline transition-colors group-hover:text-amber-600 dark:group-hover:text-[#fcc100]"
          >
            {displayTitle}
          </Link>
          {prs.length > 0 && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
              <Trophy size={10} aria-hidden="true" />
              PR
            </span>
          )}
        </div>
        {subtitle && <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">{subtitle}</p>}
      </TableCell>

      <TableCell className="whitespace-nowrap px-4 py-3.5">
        <Badge tone={source.tone}>
          <span className="inline-flex items-center gap-1">
            <SourceIcon size={11} aria-hidden="true" />
            {source.label}
          </span>
        </Badge>
      </TableCell>

      <TableCell className="whitespace-nowrap px-4 py-3.5 tabular-nums">
        <div className="font-semibold text-foreground">
          {t.sets} hiệp{t.reps > 0 ? ` · ${formatNumber(t.reps)} rep` : ''}
        </div>
        {t.volumeKg > 0 && <div className="text-xs text-muted-foreground">{formatNumber(t.volumeKg)} kg</div>}
      </TableCell>

      <TableCell className="whitespace-nowrap px-4 py-3.5 tabular-nums text-muted-foreground">
        {duration || '—'}
      </TableCell>

      <TableCell className="px-4 py-3.5">
        {log.aiSummary ? (
          aiErrors.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1">
              {aiErrors.slice(0, 2).map(err => (
                <span
                  key={err.key}
                  className="inline-flex items-center gap-1 rounded-md bg-destructive/10 px-2 py-0.5 text-[11px] font-semibold text-destructive"
                >
                  <AlertTriangle size={11} className="shrink-0" aria-hidden="true" />
                  <span className="max-w-[140px] truncate">{err.nameVi}</span>
                </span>
              ))}
              {aiErrors.length > 2 && (
                <span className="rounded-md bg-destructive/10 px-1.5 py-0.5 text-[11px] font-bold text-destructive">
                  +{aiErrors.length - 2}
                </span>
              )}
            </div>
          ) : log.aiSummary.formStatus === 'ASSESSED' ? (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 size={14} aria-hidden="true" />
              Tư thế tốt
            </span>
          ) : (
            <span className="text-xs text-muted-foreground">{aiForm?.label ?? '—'}</span>
          )
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        )}
      </TableCell>

      <TableCell className="px-3 py-3.5 text-right">
        <ChevronRight
          size={16}
          aria-hidden="true"
          className="inline-block text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground"
        />
      </TableCell>
    </TableRow>
  );
}

function MobileLogRow({ log, zone }: { log: Log; zone: string }) {
  const { t, source, prs, badge, dateOnly, duration, aiForm, aiErrors, displayTitle, SourceIcon } =
    getRowData(log, zone);

  return (
    <li>
      <Link
        href={'/ket-qua-tap/' + log.id}
        className="block p-4 no-underline transition-colors hover:bg-muted/30"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate font-bold text-foreground">{displayTitle}</span>
              {prs.length > 0 && (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                  <Trophy size={10} />
                  PR
                </span>
              )}
            </div>
            <div className="mt-0.5 text-xs tabular-nums text-muted-foreground">
              {badge.weekday}, {dateOnly} · {badge.time}
            </div>
          </div>
          <Badge tone={source.tone}>
            <span className="inline-flex items-center gap-1">
              <SourceIcon size={11} aria-hidden="true" />
              {source.label}
            </span>
          </Badge>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold tabular-nums text-foreground">
          <span>{t.sets} hiệp</span>
          {t.reps > 0 && <span>{formatNumber(t.reps)} rep</span>}
          {t.volumeKg > 0 && <span>{formatNumber(t.volumeKg)} kg</span>}
          {duration && <span className="text-muted-foreground">{duration}</span>}
        </div>

        {log.aiSummary && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {aiErrors.length > 0 ? (
              <>
                {aiErrors.slice(0, 2).map(err => (
                  <span
                    key={err.key}
                    className="inline-flex items-center gap-1 rounded-md bg-destructive/10 px-2 py-0.5 text-[11px] font-semibold text-destructive"
                  >
                    <AlertTriangle size={11} />
                    {err.nameVi}
                  </span>
                ))}
                {aiErrors.length > 2 && (
                  <span className="text-[11px] font-semibold text-destructive">+{aiErrors.length - 2}</span>
                )}
              </>
            ) : (
              <span className="text-xs text-muted-foreground">{aiForm?.label}</span>
            )}
          </div>
        )}
      </Link>
    </li>
  );
}
