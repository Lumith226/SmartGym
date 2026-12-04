'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { workout, type Page } from '../workout/api';
import { Feedback } from '../workout/shared';
import { addDays, localInstant, todayIn } from '../workout/time';
import { Badge, Button, ButtonLink, EmptyState, Loading, Segmented, StatCard } from '../../components/ui/page-kit';
import { SOURCE, dayTimeLabel, durationLabel, formatNumber, logTotals, sessionTitle, userNotes } from './log-format';
import type { Log } from './types';

const PERIODS = [['7', '7 ngày'], ['30', '30 ngày'], ['90', '90 ngày'], ['365', '1 năm']] as const;
type Period = (typeof PERIODS)[number][0];

/** Logs of the last N days in the user's zone, newest first, as cards with their totals. */
export function LogList({ zone, initialPeriod = '30' }: { zone: string; initialPeriod?: Period }) {
  const [period, setPeriod] = useState<Period>(initialPeriod);
  const [items, setItems] = useState<Log[]>();
  const [next, setNext] = useState<string>();
  const [error, setError] = useState<unknown>();
  const [loadingMore, setLoadingMore] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const query = (cursor?: string) => {
    const today = todayIn(zone);
    const q = new URLSearchParams({
      limit: '20',
      from: localInstant(addDays(today, 1 - Number(period)) + 'T00:00', zone).toString(),
      to: localInstant(addDays(today, 1) + 'T00:00', zone).toString(),
    });
    if (cursor) q.set('cursor', cursor);
    return 'progress/logs?' + q;
  };

  useEffect(() => {
    const c = new AbortController();
    setItems(undefined); setError(undefined); setNext(undefined);
    workout<Page<Log>>(query(), { signal: c.signal })
      .then(r => { if (!c.signal.aborted) { setItems(r.data.items); setNext(r.data.nextCursor ?? undefined); } })
      .catch(e => { if (!c.signal.aborted) setError(e); });
    return () => c.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period, zone, attempt]);

  async function more() {
    if (!next || loadingMore) return;
    setLoadingMore(true);
    try { const r = await workout<Page<Log>>(query(next)); setItems(old => [...(old ?? []), ...r.data.items]); setNext(r.data.nextCursor ?? undefined); }
    catch (e) { setError(e); }
    finally { setLoadingMore(false); }
  }

  const loaded = items ?? [];
  const totals = loaded.reduce((sum, log) => { const t = logTotals(log); return { sets: sum.sets + t.sets, reps: sum.reps + t.reps, volume: sum.volume + t.volumeKg }; }, { sets: 0, reps: 0, volume: 0 });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented label="Khoảng thời gian" value={period} options={PERIODS} onChange={setPeriod} />
        <span className="text-xs text-muted-foreground">Theo múi giờ {zone}</span>
      </div>

      {!!error && <Feedback error={error} retry={() => setAttempt(x => x + 1)} />}
      {!items && !error && <Loading>Đang tải nhật ký...</Loading>}

      {items && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatCard label="Buổi đã ghi" value={formatNumber(loaded.length)} hint={next ? 'đã tải, còn nữa' : undefined} />
            <StatCard label="Tổng hiệp" value={formatNumber(totals.sets)} />
            <StatCard label="Tổng rep" value={formatNumber(totals.reps)} />
            <StatCard label="Khối lượng" value={formatNumber(Math.round(totals.volume))} unit="kg" />
          </div>

          {!loaded.length ? (
            <EmptyState title="Chưa có buổi tập nào trong khoảng này" action={<ButtonLink href="/app/nhat-ky/moi" variant="primary">Ghi buổi tập</ButtonLink>}>
              Hoàn thành một buổi từ kế hoạch tập hoặc ghi tay để thấy lịch sử ở đây.
            </EmptyState>
          ) : (
            <ul className="space-y-3" aria-label="Danh sách nhật ký">
              {loaded.map(log => <LogCard key={log.id} log={log} zone={zone} />)}
            </ul>
          )}

          {next && <div className="flex justify-center"><Button onClick={() => void more()} disabled={loadingMore}>{loadingMore ? 'Đang tải...' : 'Xem thêm'}</Button></div>}
        </>
      )}
    </div>
  );
}

function LogCard({ log, zone }: { log: Log; zone: string }) {
  const t = logTotals(log), source = SOURCE[log.source], title = sessionTitle(log.notes), notes = userNotes(log.notes);
  const facts = [
    `${t.sets} hiệp`,
    t.reps ? `${formatNumber(t.reps)} rep` : '',
    t.volumeKg ? `${formatNumber(t.volumeKg)} kg` : '',
    durationLabel(log.durationSeconds),
  ].filter(Boolean);
  return (
    <li>
      <Link href={'/app/nhat-ky/' + log.id} className="block rounded-lg border border-border bg-card p-4 no-underline transition-colors hover:border-[#fcc100]">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-sm font-bold text-foreground">{dayTimeLabel(log.performedAt, zone)}</div>
            {title && <div className="mt-0.5 truncate text-xs text-muted-foreground">{title}</div>}
          </div>
          <Badge tone={source.tone}>{source.label}</Badge>
        </div>
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 tabular-nums text-xs font-semibold text-foreground">
          {facts.map(f => <span key={f}>{f}</span>)}
        </div>
        <p className="mt-1.5 line-clamp-2 text-xs text-muted-foreground">{t.exercises.join(' · ')}</p>
        {notes && <p className="mt-1.5 line-clamp-1 text-xs italic text-muted-foreground">“{notes}”</p>}
      </Link>
    </li>
  );
}
