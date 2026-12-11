'use client';
import { useEffect, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Flame, Plus, X } from 'lucide-react';
import { workout, message } from '../workout/api';
import { addDays, todayIn } from '../workout/time';
import { Button, FIELD, Notice } from '../../components/ui/page-kit';
import { cn } from '../../lib/utils';
import { toast } from '../../lib/toast';

export interface NutritionEntry { id: string; date: string; name: string; calories: number; proteinG: number; carbsG: number; fatG: number; createdAt: string }
interface DayTotal { date: string; calories: number; proteinG: number; carbsG: number; fatG: number; count: number }
type Food = Omit<NutritionEntry, 'id' | 'date' | 'createdAt'>;
export interface Targets { calories: number; protein: number; carbs: number; fat: number }

const PRESETS: Food[] = [
  { name: 'Ức gà áp chảo · 150g', calories: 248, proteinG: 46, carbsG: 0, fatG: 5 },
  { name: 'Cơm trắng · 1 chén', calories: 170, proteinG: 3.5, carbsG: 37, fatG: 0.4 },
  { name: 'Khoai lang luộc · 150g', calories: 129, proteinG: 2.4, carbsG: 30, fatG: 0.2 },
  { name: 'Trứng luộc · 2 quả', calories: 155, proteinG: 13, carbsG: 1.1, fatG: 11 },
  { name: 'Whey Protein · 1 muỗng', calories: 120, proteinG: 24, carbsG: 3, fatG: 1.5 },
  { name: 'Thịt bò thăn · 100g', calories: 201, proteinG: 29, carbsG: 0, fatG: 9 },
  { name: 'Yến mạch · 50g', calories: 194, proteinG: 6.5, carbsG: 34, fatG: 3.2 },
  { name: 'Chuối chín · 1 quả', calories: 105, proteinG: 1.3, carbsG: 27, fatG: 0.4 },
];
/** Foods kept only in this browser before T89 moved the diary to the account. */
const LEGACY_KEY = 'smartgym_macro_tracker_v1';
const SAMPLE_IDS = new Set(['seed-1', 'seed-2', 'seed-3']);

const n1 = (v: number) => Math.round(v * 10) / 10;
const num = (v: number) => v.toLocaleString('vi-VN', { maximumFractionDigits: 1 });
const dayLabel = (date: string, today: string) => date === today ? 'Hôm nay' : date === addDays(today, -1) ? 'Hôm qua'
  : new Intl.DateTimeFormat('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', timeZone: 'UTC' }).format(new Date(date + 'T00:00:00Z'));
const short = (date: string) => new Intl.DateTimeFormat('vi-VN', { weekday: 'short', timeZone: 'UTC' }).format(new Date(date + 'T00:00:00Z'));

function readLegacy(): Food[] {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(LEGACY_KEY) ?? '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(x => x && !SAMPLE_IDS.has(x.id) && typeof x.name === 'string' && x.name.trim() && Number.isFinite(x.calories))
      .map(x => ({ name: String(x.name).trim().slice(0, 120), calories: Math.min(5000, Math.max(0, Number(x.calories))),
        proteinG: Math.min(500, Math.max(0, Number(x.protein) || 0)), carbsG: Math.min(500, Math.max(0, Number(x.carbs) || 0)), fatG: Math.min(500, Math.max(0, Number(x.fat) || 0)) }));
  } catch { return []; }
}

function Meter({ label, value, target, color }: { label: string; value: number; target: number; color: string }) {
  return (
    <div>
      <div className="flex items-baseline justify-between text-xs font-semibold"><span className="text-foreground">{label}</span><span className="tabular-nums text-muted-foreground">{num(value)}/{num(target)} g</span></div>
      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted"><div className={cn('h-full rounded-full transition-all', color)} style={{ width: `${Math.min(100, (value / Math.max(1, target)) * 100)}%` }} /></div>
    </div>
  );
}

/** Food diary of the account, per local day: totals against the targets, add/remove foods and the last 7 days. */
export function NutritionDiary({ zone, targets, targetsSaved, settings }: { zone: string; targets: Targets; targetsSaved: boolean; settings: ReactNode }) {
  const today = todayIn(zone);
  const [date, setDate] = useState(today);
  const [entries, setEntries] = useState<NutritionEntry[]>();
  const [week, setWeek] = useState<DayTotal[]>([]);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string }>();
  const [busy, setBusy] = useState(false);
  const [legacy, setLegacy] = useState<Food[]>([]);
  const [form, setForm] = useState({ name: '', calories: '', proteinG: '', carbsG: '', fatG: '' });

  const load = (d = date) => workout<{ items: NutritionEntry[]; days: DayTotal[] }>('progress/nutrition/entries?' + new URLSearchParams({ from: addDays(d, -6), to: d }))
    .then(r => { setEntries(r.data.items.filter(i => i.date === d)); setWeek(r.data.days); setError(undefined); })
    .catch(e => setError(message(e)));
  useEffect(() => { setEntries(undefined); void load(date); }, [date]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setLegacy(readLegacy()); }, []);

  async function add(food: Food) {
    setBusy(true); setNotice(undefined);
    try { await workout('progress/nutrition/entries', { method: 'POST', body: { date, ...food } }); await load(); toast.success('Đã thêm món vào nhật ký.'); return true; }
    catch (e) { setNotice({ tone: 'error', text: message(e) }); return false; }
    finally { setBusy(false); }
  }
  async function remove(id: string) {
    setBusy(true); setNotice(undefined);
    try { await workout('progress/nutrition/entries/' + id, { method: 'DELETE' }); await load(); toast.success('Đã xóa món khỏi nhật ký.'); }
    catch (e) { setNotice({ tone: 'error', text: message(e) }); }
    finally { setBusy(false); }
  }
  async function importLegacy() {
    setBusy(true); setNotice(undefined);
    let done = 0;
    try {
      for (const food of legacy) { await workout('progress/nutrition/entries', { method: 'POST', body: { date: today, ...food } }); done++; }
      try { window.localStorage.removeItem(LEGACY_KEY); } catch {}
      setLegacy([]); setNotice({ tone: 'success', text: `Đã chuyển ${done} món vào nhật ký hôm nay.` }); toast.success(`Đã chuyển ${done} món vào nhật ký hôm nay.`);
    } catch (e) {
      setLegacy(legacy.slice(done));
      try { window.localStorage.setItem(LEGACY_KEY, JSON.stringify(legacy.slice(done).map(f => ({ name: f.name, calories: f.calories, protein: f.proteinG, carbs: f.carbsG, fat: f.fatG })))); } catch {}
      setNotice({ tone: 'error', text: `Đã chuyển ${done}/${legacy.length} món. ${message(e)}` });
    } finally { setBusy(false); if (date === today) await load(today); else setDate(today); }
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const p = Number(form.proteinG) || 0, c = Number(form.carbsG) || 0, f = Number(form.fatG) || 0;
    const calories = form.calories === '' ? Math.round(p * 4 + c * 4 + f * 9) : Number(form.calories);
    if (!form.name.trim()) return;
    if (!Number.isFinite(calories) || calories < 0 || calories > 5000 || [p, c, f].some(v => v < 0 || v > 500)) { setNotice({ tone: 'error', text: 'Calo 0–5000 kcal, mỗi chất 0–500 g.' }); return; }
    if (await add({ name: form.name.trim(), calories, proteinG: p, carbsG: c, fatG: f })) setForm({ name: '', calories: '', proteinG: '', carbsG: '', fatG: '' });
  }

  const total = (entries ?? []).reduce((a, x) => ({ calories: a.calories + x.calories, proteinG: a.proteinG + x.proteinG, carbsG: a.carbsG + x.carbsG, fatG: a.fatG + x.fatG }), { calories: 0, proteinG: 0, carbsG: 0, fatG: 0 });
  const left = Math.round(targets.calories - total.calories);
  const days = Array.from({ length: 7 }, (_, i) => addDays(date, i - 6));
  const peak = Math.max(targets.calories, ...week.map(d => d.calories), 1);
  const estimated = form.calories === '' && (form.proteinG || form.carbsG || form.fatG) ? Math.round((Number(form.proteinG) || 0) * 4 + (Number(form.carbsG) || 0) * 4 + (Number(form.fatG) || 0) * 9) : undefined;

  return (
    <div className="space-y-6">
      {legacy.length > 0 && (
        <Notice tone="info" className="flex flex-wrap items-center justify-between gap-3">
          <span>Trình duyệt này còn {legacy.length} món ghi trước đây (chỉ lưu trên máy). Chuyển vào nhật ký hôm nay để giữ trong tài khoản?</span>
          <Button variant="primary" className="h-8 px-3 text-xs" disabled={busy} onClick={() => void importLegacy()}>Chuyển vào hôm nay</Button>
        </Notice>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <Button variant="outline" className="h-9 w-9 px-0" aria-label="Ngày trước" onClick={() => setDate(addDays(date, -1))}><ChevronLeft size={16} /></Button>
          <input type="date" aria-label="Chọn ngày" max={today} value={date} onChange={e => e.target.value && e.target.value <= today && setDate(e.target.value)} className={cn(FIELD, 'h-9 w-40')} />
          <Button variant="outline" className="h-9 w-9 px-0" aria-label="Ngày sau" disabled={date >= today} onClick={() => setDate(addDays(date, 1))}><ChevronRight size={16} /></Button>
          {date !== today && <Button variant="ghost" className="h-9 px-3 text-xs" onClick={() => setDate(today)}>Về hôm nay</Button>}
        </div>
        <span className="inline-block text-sm font-semibold text-foreground first-letter:uppercase">{dayLabel(date, today)}</span>
      </div>
      {error && <Notice tone="error">{error} <button type="button" className="font-semibold underline" onClick={() => void load()}>Thử lại</button></Notice>}

      <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
        <div className="md:col-span-5">{settings}</div>
        <div className="flex flex-col justify-between rounded-2xl border border-border bg-card p-5 shadow-xs sm:p-7 md:col-span-7">
          <div className="flex flex-wrap items-baseline justify-between gap-4">
            <div>
              <span className="block text-xs font-semibold text-muted-foreground">Đã nạp · {dayLabel(date, today)}</span>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-4xl font-extrabold tracking-tight tabular-nums text-foreground sm:text-5xl">{num(Math.round(total.calories))}</span>
                <span className="text-sm font-semibold text-muted-foreground">/ {num(targets.calories)} kcal</span>
              </div>
            </div>
            <div className="text-right">
              <span className={cn('block text-xs font-semibold', left >= 0 ? 'text-primary' : 'text-amber-600 dark:text-amber-400')}>{left >= 0 ? 'Còn lại' : 'Vượt mục tiêu'}</span>
              <strong className={cn('mt-1 block text-2xl font-extrabold tabular-nums sm:text-3xl', left >= 0 ? 'text-primary' : 'text-amber-600 dark:text-amber-400')}>{num(Math.abs(left))} kcal</strong>
            </div>
          </div>
          <div className="my-6 h-2.5 w-full overflow-hidden rounded-full bg-muted">
            <div style={{ width: `${Math.min(100, (total.calories / Math.max(1, targets.calories)) * 100)}%` }} className={cn('h-full rounded-full transition-all', left >= 0 ? 'bg-[#e0183a]' : 'bg-amber-500')} />
          </div>
          <div className="grid grid-cols-1 gap-4 border-t border-border/80 pt-5 sm:grid-cols-3 sm:gap-6">
            <Meter label="Đạm" value={n1(total.proteinG)} target={targets.protein} color="bg-emerald-500" />
            <Meter label="Tinh bột" value={n1(total.carbsG)} target={targets.carbs} color="bg-amber-500" />
            <Meter label="Chất béo" value={n1(total.fatG)} target={targets.fat} color="bg-sky-500" />
          </div>
          <p className="mt-4 text-xs text-muted-foreground">{targetsSaved ? 'Mục tiêu theo chỉ số đã lưu trong tài khoản.' : 'Đang dùng mức mẫu; lưu hồ sơ ở tab "Hồ sơ của tôi" để có mục tiêu của bạn.'}</p>
        </div>
      </div>

      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
        <div className="space-y-6 rounded-2xl border border-border bg-card p-5 shadow-xs sm:p-7 md:col-span-5">
          <div>
            <span className="block text-xs font-semibold text-muted-foreground">Thêm nhanh (số liệu ước tính)</span>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {PRESETS.map(item => (
                <button key={item.name} type="button" disabled={busy} onClick={() => void add(item)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-border/80 bg-muted/40 px-3 py-1.5 text-xs font-semibold text-foreground transition-all hover:border-primary/40 hover:bg-muted disabled:opacity-50">
                  <Plus size={12} className="text-primary" /><span>{item.name}</span>
                </button>
              ))}
            </div>
          </div>
          <form onSubmit={submit} className="space-y-3 border-t border-border/80 pt-5">
            <span className="block text-xs font-semibold text-muted-foreground">Tự nhập món</span>
            <input aria-label="Tên món" placeholder="Tên món ăn" maxLength={120} required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} className={FIELD} />
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {([['calories', 'Kcal', 1], ['proteinG', 'Đạm (g)', 0.1], ['carbsG', 'Carb (g)', 0.1], ['fatG', 'Béo (g)', 0.1]] as const).map(([key, label, step]) => (
                <input key={key} aria-label={label} type="number" min={0} max={key === 'calories' ? 5000 : 500} step={step} placeholder={key === 'calories' && estimated !== undefined ? `≈ ${estimated}` : label}
                  value={form[key]} onChange={e => setForm({ ...form, [key]: e.target.value })} className={cn(FIELD, 'h-9 px-2.5 text-xs')} />
              ))}
            </div>
            <p className="text-[12px] text-muted-foreground">Bỏ trống Kcal để tự tính từ đạm, carb, béo (4/4/9 kcal mỗi gam).</p>
            <Button type="submit" variant="primary" className="w-full" disabled={busy}>Thêm vào {dayLabel(date, today).toLowerCase()}</Button>
          </form>
        </div>

        <div className="rounded-2xl border border-border bg-card p-5 shadow-xs sm:p-7 md:col-span-7">
          <div className="border-b border-border/80 pb-3.5 text-xs font-semibold text-muted-foreground">Món đã ăn ({entries?.length ?? 0})</div>
          {!entries ? <p role="status" className="py-10 text-center text-sm text-muted-foreground">Đang tải...</p> : entries.length === 0 ? (
            <div className="py-14 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground"><Flame size={20} /></div>
              <p className="m-0 mt-3 text-sm font-semibold text-foreground">Chưa ghi món nào trong ngày này</p>
              <p className="m-0 mt-1 text-xs text-muted-foreground">Chọn món có sẵn hoặc tự nhập ở bên trái.</p>
            </div>
          ) : (
            <ul className="m-0 list-none divide-y divide-border/60 p-0" aria-label="Món đã ăn">
              {entries.map(item => (
                <li key={item.id} className="m-0 flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-foreground">{item.name}</span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">{num(item.proteinG)}g đạm · {num(item.carbsG)}g carb · {num(item.fatG)}g béo</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="rounded-lg border border-primary/20 bg-primary/10 px-2.5 py-1 text-xs font-bold tabular-nums text-primary">{num(item.calories)} kcal</span>
                    <button type="button" disabled={busy} onClick={() => void remove(item.id)} aria-label={`Xóa ${item.name}`}
                      className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"><X size={15} /></button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <section aria-label="Calo 7 ngày" className="rounded-2xl border border-border bg-card p-5 shadow-xs sm:p-7">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="text-xs font-semibold text-muted-foreground">7 ngày đến {dayLabel(date, today).toLowerCase()}</span>
          <span className="text-xs text-muted-foreground">Vạch vàng: mục tiêu {num(targets.calories)} kcal · bấm cột để xem ngày</span>
        </div>
        <div className="relative mt-4 flex h-36 items-end gap-2">
          <div className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-primary" style={{ bottom: `${(targets.calories / peak) * 100}%` }} />
          {days.map(d => {
            const t = week.find(x => x.date === d);
            return (
              <button key={d} type="button" onClick={() => setDate(d)} aria-label={`${d}: ${num(t?.calories ?? 0)} kcal`}
                className="flex h-full flex-1 cursor-pointer flex-col items-center justify-end gap-1">
                <span className="text-[12px] font-semibold tabular-nums text-muted-foreground">{t ? num(Math.round(t.calories)) : ''}</span>
                <span className={cn('w-full max-w-10 rounded-t-md', d === date ? 'bg-[#e0183a]' : 'bg-muted-foreground/30')} style={{ height: `${((t?.calories ?? 0) / peak) * 80}%`, minHeight: t ? 4 : 0 }} />
              </button>
            );
          })}
        </div>
        <div className="mt-2 flex gap-2">{days.map(d => <span key={d} className={cn('flex-1 text-center text-[12px]', d === date ? 'font-bold text-foreground' : 'text-muted-foreground')}>{short(d)}</span>)}</div>
      </section>
    </div>
  );
}
