'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarCheck2,
  Camera,
  CheckCircle2,
  FileVideo,
  PenLine,
  Search,
  Trophy,
  BarChart3,
  Play,
  Film,
} from 'lucide-react';
import { workout, type Page } from '../workout/api';
import { Feedback } from '../workout/shared';
import { addDays, localInstant, todayIn } from '../workout/time';
import { Badge, Button, ButtonLink, Loading } from '../../components/ui/page-kit';
import { cn } from '../../lib/utils';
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
  dayGroupLabel,
  sessionTitle,
  userNotes,
  isWholeVideo,
} from './log-format';
import type { Log } from './types';
import { Dropdown } from '../../components/ui/dropdown-select';

const PAGE_SIZE = 10;

type Period = 'today' | 'week' | 'month' | '7' | '30' | '90' | '365' | 'all' | 'custom';

const PERIOD_LABELS: Record<Period, string> = {
  today: 'Hôm nay',
  '7': '7 ngày qua',
  '30': '30 ngày qua',
  week: 'Tuần này',
  month: 'Tháng này',
  '90': '90 ngày qua',
  '365': '1 năm qua',
  all: 'Tất cả thời gian',
  custom: 'Chọn ngày hoặc khoảng ngày…',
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
  const [page, setPage] = useState(1);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [error, setError] = useState<unknown>();
  const [attempt, setAttempt] = useState(0);

  const query = (cursor?: string) => {
    const today = todayIn(zone);
    const q = new URLSearchParams({ limit: '100' });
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
    // Every session of the period is read, so that counts, search and page numbers cover all of them.
    (async () => {
      const all: Log[] = [];
      let cursor: string | undefined;
      do {
        const r: { data: Page<Log> } = await workout<Page<Log>>(query(cursor), { signal: c.signal });
        all.push(...r.data.items);
        cursor = r.data.nextCursor ?? undefined;
      } while (cursor);
      if (!c.signal.aborted) setItems(all);
    })().catch(e => {
      if (!c.signal.aborted) setError(e);
    });
    return () => c.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period, customFrom, customTo, zone, attempt]);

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

  useEffect(() => setPage(1), [period, customFrom, customTo, sourceFilter, search]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const shown = Math.min(page, pages);
  const goTo = (to: number) => { setPage(to); window.scrollTo({ top: 0 }); document.getElementById('noi-dung-chinh')?.scrollTo({ top: 0 }); };

  const grouped = useMemo(() => {
    const groups: { month: string; logs: Log[] }[] = [];
    for (const log of filtered.slice((shown - 1) * PAGE_SIZE, shown * PAGE_SIZE)) {
      const month = dayGroupLabel(log.performedAt, zone);
      const last = groups[groups.length - 1];
      if (last && last.month === month) last.logs.push(log);
      else groups.push({ month, logs: [log] });
    }
    return groups;
  }, [filtered, shown, zone]);
  // A day split over two pages still shows how many sessions it really has.
  const dayCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const log of filtered) { const day = dayGroupLabel(log.performedAt, zone); counts.set(day, (counts.get(day) ?? 0) + 1); }
    return counts;
  }, [filtered, zone]);

  const hasActiveFilter = sourceFilter !== 'ALL' || search.trim().length > 0;
  const avgSets = filtered.length ? Math.round((totals.sets / filtered.length) * 10) / 10 : 0;
  const periodHint =
    period === 'custom' ? `${customFrom} → ${customTo}` : PERIOD_LABELS[period].toLowerCase();

  const SIDE = 'flex w-full cursor-pointer items-center justify-between gap-2 border-b border-border py-2 text-left text-sm';
  const FIELD_CLS = 'h-10 w-full border border-border bg-card px-3 text-sm';

  return (
    <div className="grid w-full items-start gap-3 lg:grid-cols-[17rem_minmax(0,1fr)]">
      <aside aria-label="Bộ lọc kết quả tập" className="bg-muted p-4">
        <h1 className="text-2xl font-bold text-foreground">Kết quả tập</h1>
        <p className="text-sm text-muted-foreground">Lịch sử buổi tập và đánh giá kỹ thuật.</p>
        {/* On a phone the sessions come first; the totals and filters open on demand. */}
        <button type="button" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(v => !v)} className="mt-2 h-11 w-full cursor-pointer border border-border bg-card text-sm font-semibold lg:hidden">
          {filtersOpen ? 'Ẩn bộ lọc' : 'Bộ lọc và số liệu'}
        </button>
        <div className={cn(!filtersOpen && 'max-lg:hidden')}>
        {items && (
          <dl className="mt-3 grid grid-cols-2 gap-px bg-border text-center">
            {([
              ['Buổi', formatNumber(filtered.length)],
              ['Hiệp', formatNumber(totals.sets)],
              ['Rep', formatNumber(totals.reps)],
              [totals.volume ? 'Khối lượng' : 'Thời gian', totals.volume ? `${formatNumber(Math.round(totals.volume))} kg` : totals.duration ? durationLabel(totals.duration) : '—'],
            ] as [string, string][]).map(([label, value]) => (
              <div key={label} className="bg-card px-2 py-2">
                <dt className="font-display text-sm text-muted-foreground uppercase">{label}</dt>
                <dd className="font-display text-2xl leading-tight tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        )}
        <p className="mt-1 text-xs text-muted-foreground">{periodHint}</p>

        <label className="mt-3 block">
          <span className="font-display text-xl text-muted-foreground uppercase">Xem theo ngày</span>
          <input type="date" max={initialToday} value={period === 'custom' && customFrom === customTo ? customFrom : ''} className={cn(FIELD_CLS, 'mt-1')}
            onChange={e => { const v = e.target.value; if (!v) { setPeriod('30'); return; } setCustomFrom(v); setCustomTo(v); setPeriod('custom'); }} />
        </label>
        {period === 'custom' && customFrom === customTo && (
          <button type="button" onClick={() => setPeriod('30')} className="mt-1 cursor-pointer text-sm font-semibold text-primary-ink hover:underline">Bỏ chọn ngày</button>
        )}

        <div className="relative mt-3">
          <Search size={15} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground" />
          <input type="search" value={search} onChange={e => setSearch(e.target.value)} aria-label="Tìm kiếm kết quả tập" placeholder="Tìm bài tập, lỗi kỹ thuật..." className={cn(FIELD_CLS, 'pl-9')} />
        </div>
        <label className="mt-3 block">
          <span className="font-display text-xl text-muted-foreground uppercase">Khoảng thời gian</span>
          <Dropdown className="mt-1" value={period} onValueChange={v => setPeriod(v as Period)} ariaLabel="Khoảng thời gian" options={(Object.keys(PERIOD_LABELS) as Period[]).map(key => ({ value: key, label: PERIOD_LABELS[key] }))} />
        </label>
        {period === 'custom' && (
          <div className="mt-2 space-y-2">
            <label className="block text-xs text-muted-foreground">Từ ngày
              <input type="date" value={customFrom} max={initialToday} onChange={e => { const v = e.target.value; setCustomFrom(v); if (!customTo || customTo < v) setCustomTo(v); }} className={cn(FIELD_CLS, 'mt-1')} />
            </label>
            <label className="block text-xs text-muted-foreground">Đến ngày
              <input type="date" value={customTo} min={customFrom} max={initialToday} onChange={e => setCustomTo(e.target.value)} className={cn(FIELD_CLS, 'mt-1')} />
            </label>
            <p className="text-xs text-muted-foreground">Muốn xem một ngày thì chọn cùng ngày ở hai ô.</p>
          </div>
        )}

        <nav aria-label="Lọc theo nguồn buổi tập" className="mt-4 border-t border-border">
          <p className="mt-3 font-display text-xl text-muted-foreground uppercase">Nguồn</p>
          {SOURCE_FILTERS.map(f => (
            <button key={f.id} type="button" aria-pressed={sourceFilter === f.id} onClick={() => setSourceFilter(f.id)}
              className={cn(SIDE, sourceFilter === f.id ? 'font-bold text-primary-ink' : 'text-foreground hover:text-primary-ink')}>
              <span>{f.label}</span>
              {items && <span className="text-xs text-muted-foreground tabular-nums">{sourceCounts[f.id]}</span>}
            </button>
          ))}
        </nav>
        </div>
        <div className="mt-3 flex flex-wrap gap-x-4 lg:block">
          <Link href="/ke-hoach-tap" className="flex items-center gap-2 py-2 text-sm font-semibold text-primary-ink no-underline hover:underline"><Play size={15} aria-hidden="true" />Bắt đầu tập</Link>
          <Link href="/app/tien-do" className="flex items-center gap-2 py-2 text-sm text-foreground no-underline hover:text-primary-ink"><BarChart3 size={15} aria-hidden="true" />Tiến độ</Link>
        </div>
      </aside>

      <div className="min-w-0 space-y-3">
        {!!error && <Feedback error={error} retry={() => setAttempt(x => x + 1)} />}
        {!items && !error && <Loading>Đang tải kết quả tập...</Loading>}
        {items && (!loaded.length ? (
          <div className="bg-muted p-8 text-center">
            <p className="font-display text-2xl uppercase">Chưa có buổi tập nào</p>
            <p className="mt-1 text-sm text-muted-foreground">Hoàn thành một buổi tập để xem lịch sử tại đây.</p>
            <div className="mt-4"><ButtonLink href="/ke-hoach-tap" variant="primary">Bắt đầu tập</ButtonLink></div>
          </div>
        ) : !filtered.length ? (
          <div className="bg-muted p-8 text-center">
            <p className="font-display text-2xl uppercase">Không tìm thấy buổi tập phù hợp</p>
            <div className="mt-3"><Button onClick={() => { setSourceFilter('ALL'); setSearch(''); }}>Đặt lại bộ lọc</Button></div>
          </div>
        ) : grouped.map(group => (
          <section key={group.month} aria-label={group.month}>
            <h2 className="mb-1 bg-muted px-4 py-2 font-display text-xl text-muted-foreground uppercase">{group.month} <span className="text-base tabular-nums">· {dayCounts.get(group.month)} buổi</span></h2>
            <ul className="divide-y divide-border border border-border bg-card">
              {group.logs.map(log => <LogRow key={log.id} log={log} zone={zone} />)}
            </ul>
          </section>
        )))}
        {items && pages > 1 && (
          <nav aria-label="Trang kết quả" className="flex flex-wrap items-center justify-center gap-1 pt-1">
            <Button onClick={() => goTo(shown - 1)} disabled={shown === 1}>Trước</Button>
            {Array.from({ length: pages }, (_, i) => i + 1).filter(n => n === 1 || n === pages || Math.abs(n - shown) <= 2).map((n, i, list) => (
              <span key={n} className="contents">
                {i > 0 && n - list[i - 1] > 1 && <span className="px-1 text-muted-foreground">…</span>}
                <button type="button" aria-current={n === shown ? 'page' : undefined} onClick={() => goTo(n)}
                  className={cn('size-10 cursor-pointer text-sm font-semibold tabular-nums', n === shown ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground hover:text-primary-ink')}>{n}</button>
              </span>
            ))}
            <Button onClick={() => goTo(shown + 1)} disabled={shown === pages}>Sau</Button>
          </nav>
        )}
      </div>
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
    ? log.aiSummary?.source === 'VIDEO' || /^Tập theo video$/m.test(log.notes ?? '')
      ? FileVideo
      : Camera
    : log.source === 'OCCURRENCE'
      ? CalendarCheck2
      : PenLine;

  return { t, source, prs, badge, dateOnly, duration, isAi, aiForm, aiErrors, displayTitle, subtitle, SourceIcon };
}

function LogRow({ log, zone }: { log: Log; zone: string }) {
  const { t, source, prs, badge, dateOnly, duration, aiForm, aiErrors, displayTitle, subtitle, SourceIcon } = getRowData(log, zone);
  return (
    <li>
      <Link href={'/ket-qua-tap/' + log.id} className="grid grid-cols-[5rem_minmax(0,1fr)] text-foreground no-underline hover:bg-muted/40 sm:grid-cols-[6.5rem_minmax(0,1fr)]">
        <span className="flex flex-col items-center justify-center bg-muted py-3 text-center">
          <span className="font-display text-2xl leading-tight font-bold uppercase">{badge.weekday}</span>
          <span className="text-sm text-muted-foreground tabular-nums">{dateOnly}</span>
          <span className="text-xs text-muted-foreground tabular-nums">{badge.time}</span>
        </span>
        <span className="flex min-w-0 flex-wrap items-center justify-between gap-3 px-4 py-4">
          <span className="min-w-0 flex-1 basis-64">
            <span className="block font-display text-2xl leading-tight font-bold break-words uppercase sm:text-3xl">{displayTitle}{isWholeVideo(log.notes) && <span role="img" aria-label="Chấm từ video tải lên" title="Chấm từ video tải lên" className="ml-2 inline-block align-middle text-muted-foreground"><Film size={18} aria-hidden="true" /></span>}</span>
            {subtitle && <span className="block text-sm text-muted-foreground">{subtitle}</span>}
            <span className="mt-1 block text-sm font-semibold tabular-nums">
              {t.sets} hiệp{t.reps > 0 ? ` · ${formatNumber(t.reps)} rep` : ''}{t.volumeKg > 0 ? ` · ${formatNumber(t.volumeKg)} kg` : ''}{duration ? <span className="font-normal text-muted-foreground"> · {duration}</span> : null}
            </span>
          </span>
          <span className="flex shrink-0 flex-wrap items-center gap-1.5 sm:flex-col sm:items-end">
            <Badge tone={source.tone}><span className="inline-flex items-center gap-1"><SourceIcon size={11} aria-hidden="true" />{source.label}</span></Badge>
            {prs.length > 0 && <span className="inline-flex items-center gap-1 bg-primary px-2 py-0.5 text-xs font-bold text-primary-foreground"><Trophy size={11} aria-hidden="true" />PR</span>}
            {log.aiSummary && (aiErrors.length > 0
              ? <span className="inline-flex items-center gap-1 bg-destructive/10 px-2 py-0.5 text-xs font-semibold text-destructive"><AlertTriangle size={11} aria-hidden="true" />{aiErrors.length} lỗi kỹ thuật</span>
              : log.aiSummary.formStatus === 'ASSESSED'
                ? <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400"><CheckCircle2 size={13} aria-hidden="true" />Tư thế tốt</span>
                : <span className="text-xs text-muted-foreground">{aiForm?.label}</span>)}
          </span>
        </span>
      </Link>
    </li>
  );
}
