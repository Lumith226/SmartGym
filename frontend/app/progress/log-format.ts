import type { Log } from './types';

export type LogTotals = { sets: number; reps: number; volumeKg: number; seconds: number; exercises: string[] };

/** What a log adds up to. Volume only counts sets with both reps and kg, as the summary API does. */
export function logTotals(log: Pick<Log, 'sets'>): LogTotals {
  let reps = 0, volumeKg = 0, seconds = 0;
  for (const s of log.sets) {
    reps += s.repetitions ?? 0;
    seconds += s.repetitions === undefined ? s.durationSeconds ?? 0 : 0;
    if (s.repetitions && s.weightKg) volumeKg += s.repetitions * s.weightKg;
  }
  return { sets: log.sets.length, reps, volumeKg: Math.round(volumeKg * 10) / 10, seconds, exercises: [...new Set(log.sets.map(s => s.exerciseNameVi))] };
}

/** "45 phút", "1 giờ 5 phút", "40 giây". */
export function durationLabel(seconds?: number) {
  if (!seconds) return '';
  if (seconds < 60) return `${seconds} giây`;
  const minutes = Math.round(seconds / 60), h = Math.floor(minutes / 60), m = minutes % 60;
  return h ? `${h} giờ${m ? ` ${m} phút` : ''}` : `${m} phút`;
}

const part = (instant: string, zone: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('vi-VN', { timeZone: zone, ...options }).format(new Date(instant));

/** "Thứ Sáu, 04/12/2026 · 10:36" in the given zone. */
export function dayTimeLabel(instant: string, zone: string) {
  const weekday = part(instant, zone, { weekday: 'long' });
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)}, ${part(instant, zone, { day: '2-digit', month: '2-digit', year: 'numeric' })} · ${part(instant, zone, { hour: '2-digit', minute: '2-digit', hour12: false })}`;
}

export const SOURCE: Record<Log['source'], { label: string; tone: 'accent' | 'success' | 'muted' }> = {
  MANUAL: { label: 'Tập ngay', tone: 'muted' },
  OCCURRENCE: { label: 'Theo lịch', tone: 'success' },
  POSE: { label: 'Từ Phòng tập AI', tone: 'accent' },
  AI: { label: 'Tập với AI', tone: 'accent' },
};

/**
 * The plan and day written by a live session ("Phiên tập từ "X" — Thứ Sáu: Y"), if any, as "X · Y". The day
 * label before ": " is dropped: the log shows its own date, and older logs wrote a start time there instead.
 */
export function sessionTitle(notes?: string) {
  const match = /^Phiên tập từ "(.+)" — (.+)$/m.exec(notes ?? '');
  if (!match) return undefined;
  const at = match[2].indexOf(': ');
  const day = at >= 0 ? match[2].slice(at + 2) : match[2];
  return match[1] === day ? day : `${match[1]} · ${day}`;
}

/** The system note that marks a result graded from a whole uploaded video (written by the pose studio). */
export const isWholeVideo = (notes?: string) => /^Chấm cả video với AI$/m.test(notes ?? '');

/** The user's own notes, without auto-generated system lines. */
export function userNotes(notes?: string) {
  return (notes ?? '')
    .split('\n')
    .filter(
      line =>
        !/^Phiên tập từ "/.test(line) &&
        !/^PR mới: /.test(line) &&
        !/^(Tập với AI|Tập theo video|Tập với camera|Chấm cả video với AI)$/i.test(line.trim()),
    )
    .join('\n')
    .trim();
}

export const formatNumber = (value: number) => value.toLocaleString('vi-VN', { maximumFractionDigits: 1 });

/** Lines recording new personal records written by a live session ("PR mới: ..."). */
export function extractPrs(notes?: string): string[] {
  return (notes ?? '')
    .split('\n')
    .filter(line => /^PR mới:\s*/.test(line))
    .map(line => line.replace(/^PR mới:\s*/, '').trim())
    .filter(Boolean);
}

/** "Tháng 12, 2026" in the given time zone for grouping sessions by month. */
export function dayGroupLabel(instant: string, zone: string): string {
  return new Intl.DateTimeFormat('vi-VN', { timeZone: zone, weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(instant));
}

export function monthGroupLabel(instant: string, zone: string): string {
  const m = part(instant, zone, { month: 'numeric' });
  const y = part(instant, zone, { year: 'numeric' });
  return `Tháng ${m}, ${y}`;
}

/** Compact date badge parts for a session card: day ("06"), short weekday ("Th 7" / "CN"), time ("10:36"). */
export function dateBadgeParts(instant: string, zone: string) {
  const day = part(instant, zone, { day: '2-digit' });
  const weekday = part(instant, zone, { weekday: 'short' });
  const time = part(instant, zone, { hour: '2-digit', minute: '2-digit', hour12: false });
  return { day, weekday, time };
}

/** Group sets of a log by exercise name in first-seen order with set count & max weight. */
export function exerciseBreakdown(log: Pick<Log, 'sets'>): { name: string; sets: number; topWeight?: number }[] {
  const map = new Map<string, { name: string; sets: number; topWeight?: number }>();
  for (const s of log.sets) {
    const cur = map.get(s.exerciseNameVi) ?? { name: s.exerciseNameVi, sets: 0 };
    cur.sets += 1;
    if (s.weightKg && (!cur.topWeight || s.weightKg > cur.topWeight)) cur.topWeight = s.weightKg;
    map.set(s.exerciseNameVi, cur);
  }
  return [...map.values()];
}
