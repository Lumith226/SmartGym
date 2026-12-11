'use client';
import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { workout, message, WorkoutError } from '../workout/api';
import { localInstant, localValue } from '../workout/time';
import { cn } from '../../lib/utils';
import { Button, EmptyState, FIELD, LABEL, Loading, Notice, Panel, StatCard } from '../../components/ui/page-kit';
import { toast } from '../../lib/toast';

export interface Measurement { id: string; measuredAt: string; weightKg: number; bmi: number; notes: string | null }

const kg = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 1 });
const day = (instant: string, zone: string) =>
  new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: zone }).format(new Date(instant));

/** Weight over time (oldest left) as a line with a dot per weigh-in. */
function WeightChart({ items, zone }: { items: Measurement[]; zone: string }) {
  const points = [...items].reverse();
  if (points.length < 2) return null;
  const w = points.map(p => p.weightKg), min = Math.min(...w), max = Math.max(...w), span = Math.max(1, max - min);
  const t0 = Date.parse(points[0].measuredAt), t1 = Date.parse(points[points.length - 1].measuredAt), dt = Math.max(1, t1 - t0);
  const xy = points.map(p => [20 + ((Date.parse(p.measuredAt) - t0) / dt) * 560, 20 + (1 - (p.weightKg - min) / span) * 120] as const);
  const short = (i: string) => new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', timeZone: zone }).format(new Date(i));
  return (
    <figure className="m-0">
      <svg viewBox="0 0 600 170" role="img" aria-label={`Biểu đồ cân nặng từ ${kg(points[0].weightKg)} kg đến ${kg(points[points.length - 1].weightKg)} kg`} className="h-44 w-full">
        <line x1="20" y1="140" x2="580" y2="140" className="stroke-border" />
        <text x="4" y="24" className="fill-muted-foreground text-[12px]">{kg(max)}</text>
        <text x="4" y="140" className="fill-muted-foreground text-[12px]">{kg(min)}</text>
        <polyline fill="none" stroke="#db2626" strokeWidth="3" strokeLinejoin="round" points={xy.map(p => p.join(',')).join(' ')} />
        {xy.map(([x, y], i) => <circle key={points[i].id} cx={x} cy={y} r="4" fill="#e0183a"><title>{`${day(points[i].measuredAt, zone)}: ${kg(points[i].weightKg)} kg`}</title></circle>)}
        <text x="20" y="162" className="fill-muted-foreground text-[12px]">{short(points[0].measuredAt)}</text>
        <text x="580" y="162" textAnchor="end" className="fill-muted-foreground text-[12px]">{short(points[points.length - 1].measuredAt)}</text>
      </svg>
    </figure>
  );
}

/** Weigh-ins of the user: chart, quick add and delete. `version` changes when the goal was saved elsewhere. */
export function WeightPanel({ zone, version = 0, onChange }: { zone: string; version?: number; onChange?: (items: Measurement[]) => void }) {
  const [items, setItems] = useState<Measurement[]>();
  const [error, setError] = useState<string>();
  const [weight, setWeight] = useState('');
  const [notes, setNotes] = useState('');
  const [at, setAt] = useState('');
  const [height, setHeight] = useState('');
  const [needHeight, setNeedHeight] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string }>();
  const [confirm, setConfirm] = useState<string>();

  const load = () => workout<{ items: Measurement[] }>('progress/metrics/measurements?limit=90')
    .then(r => { setItems(r.data.items); setError(undefined); onChange?.(r.data.items); })
    .catch(e => setError(message(e)));
  useEffect(() => { void load(); }, [version]); // eslint-disable-line react-hooks/exhaustive-deps

  const nowLocal = () => localValue(new Date().toISOString(), zone);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const value = Number(weight.replace(',', '.'));
    if (!Number.isFinite(value) || value < 25 || value > 250) { setNotice({ tone: 'error', text: 'Cân nặng phải từ 25 đến 250 kg.' }); return; }
    let measuredAt: string | undefined;
    if (at) {
      try { measuredAt = localInstant(at, zone).toString(); } catch { setNotice({ tone: 'error', text: 'Thời điểm cân không hợp lệ.' }); return; }
      if (Date.parse(measuredAt) > Date.now()) { setNotice({ tone: 'error', text: 'Thời điểm cân không được ở tương lai.' }); return; }
    }
    const heightCm = needHeight ? Number(height) : undefined;
    if (heightCm !== undefined && (!Number.isFinite(heightCm) || heightCm < 100 || heightCm > 250)) { setNotice({ tone: 'error', text: 'Chiều cao phải từ 100 đến 250 cm.' }); return; }
    setBusy(true); setNotice(undefined);
    try {
      await workout('progress/metrics/measurements', { method: 'POST', body: { weightKg: value, ...(heightCm ? { heightCm } : {}), ...(measuredAt ? { measuredAt } : {}), ...(notes.trim() ? { notes: notes.trim() } : {}) } });
      setWeight(''); setNotes(''); setAt(''); setNeedHeight(false);
      setNotice({ tone: 'success', text: `Đã ghi ${kg(value)} kg.` }); toast.success(`Đã ghi ${kg(value)} kg.`);
      await load();
    } catch (err) {
      if (err instanceof WorkoutError && err.code === 'HEIGHT_REQUIRED') { setNeedHeight(true); setNotice({ tone: 'error', text: 'Chưa có chiều cao đã lưu. Nhập chiều cao để tính BMI cho lần cân này.' }); }
      else setNotice({ tone: 'error', text: message(err) });
    }
    finally { setBusy(false); }
  }

  async function remove(id: string) {
    setBusy(true); setNotice(undefined);
    try { await workout('progress/metrics/measurements/' + id, { method: 'DELETE' }); setConfirm(undefined); await load(); toast.success('Đã xóa số đo cân nặng.'); }
    catch (err) { setNotice({ tone: 'error', text: message(err) }); }
    finally { setBusy(false); }
  }

  const latest = items?.[0], oldest = items?.[items.length - 1];
  const change = latest && oldest && latest.id !== oldest.id ? Math.round((latest.weightKg - oldest.weightKg) * 10) / 10 : undefined;

  return (
    <Panel title="Cân nặng" description="Ghi lại mỗi lần cân để theo dõi xu hướng. Mỗi lần lưu mục tiêu cũng được ghi một lần cân.">
      {error && <Notice tone="error">{error} <button type="button" className="font-semibold underline" onClick={() => void load()}>Thử lại</button></Notice>}
      {!items && !error && <Loading>Đang tải cân nặng...</Loading>}
      {items && (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <StatCard label="Lần cân gần nhất" value={latest ? kg(latest.weightKg) : '—'} unit={latest ? 'kg' : undefined} hint={latest ? day(latest.measuredAt, zone) : 'Chưa có lần cân'} />
            <StatCard label="Thay đổi" value={change === undefined ? '—' : (change > 0 ? '+' : '') + kg(change)} unit={change === undefined ? undefined : 'kg'} hint={oldest && change !== undefined ? `từ ${day(oldest.measuredAt, zone).split(' ')[0]}` : 'Cần ít nhất 2 lần cân'} />
            <StatCard label="BMI hiện tại" value={latest ? latest.bmi.toLocaleString('vi-VN', { maximumFractionDigits: 1 }) : '—'} hint="Theo chiều cao đã lưu" />
          </div>
          <WeightChart items={items} zone={zone} />
        </>
      )}
      <form onSubmit={add} className={cn('grid grid-cols-1 gap-3 rounded-lg border border-border bg-muted/30 p-3 sm:grid-cols-[8rem_1fr_12rem_auto] sm:items-end', needHeight && 'sm:grid-cols-[8rem_8rem_1fr_12rem_auto]')}>
        <label className="space-y-1"><span className={LABEL}>Cân nặng (kg)</span>
          <input className={FIELD} inputMode="decimal" type="number" min={25} max={250} step={0.1} required value={weight} onChange={e => setWeight(e.target.value)} placeholder="65.5" /></label>
        {needHeight && <label className="space-y-1"><span className={LABEL}>Chiều cao (cm)</span>
          <input className={FIELD} type="number" min={100} max={250} step={0.5} required autoFocus value={height} onChange={e => setHeight(e.target.value)} placeholder="170" /></label>}
        <label className="space-y-1"><span className={LABEL}>Ghi chú (không bắt buộc)</span>
          <input className={FIELD} maxLength={300} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Sáng, trước khi ăn" /></label>
        <label className="space-y-1"><span className={LABEL}>Thời điểm (mặc định bây giờ)</span>
          <input className={FIELD} type="datetime-local" max={nowLocal()} value={at} onChange={e => setAt(e.target.value)} /></label>
        <Button type="submit" variant="primary" disabled={busy}>{busy ? 'Đang lưu...' : 'Ghi cân nặng'}</Button>
      </form>
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      {items && !items.length && <EmptyState title="Chưa có lần cân nào">Nhập cân nặng ở trên hoặc lưu hồ sơ ở trang Công cụ.</EmptyState>}
      {items && items.length > 0 && (
        <ul className="m-0 list-none divide-y divide-border/70 p-0" aria-label="Lịch sử cân nặng">
          {items.slice(0, 10).map(item => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <div className="min-w-0">
                <span className="text-sm font-semibold tabular-nums text-foreground">{kg(item.weightKg)} kg</span>
                <span className="ml-2 text-xs text-muted-foreground">BMI {item.bmi.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} · {day(item.measuredAt, zone)}</span>
                {item.notes && <span className="block text-xs text-muted-foreground">{item.notes}</span>}
              </div>
              {confirm === item.id ? (
                <span className="flex items-center gap-2 text-xs">
                  <span className="text-muted-foreground">Xóa lần cân này?</span>
                  <Button variant="danger" className="h-8 px-3 text-xs" disabled={busy} onClick={() => void remove(item.id)}>Xóa</Button>
                  <Button variant="ghost" className="h-8 px-3 text-xs" onClick={() => setConfirm(undefined)}>Hủy</Button>
                </span>
              ) : (
                <button type="button" aria-label={`Xóa lần cân ${kg(item.weightKg)} kg`} onClick={() => setConfirm(item.id)}
                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive">
                  <Trash2 size={15} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
