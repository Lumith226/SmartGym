import type { Log } from './types';

export type LogTotals = { sets: number; reps: number; volumeKg: number; seconds: number; exercises: string[] };

/** What a log adds up to. Volume only counts sets with both reps and kg, as the summary API does. */
export function logTotals(log: Pick<Log, 'sets'>): LogTotals {
  let reps = 0, volumeKg = 0, seconds = 0;
  for (const s of log.sets) {
    reps += s.repetitions ?? 0;
    seconds += s.durationSeconds ?? 0;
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
  MANUAL: { label: 'Nhập tay', tone: 'muted' },
  OCCURRENCE: { label: 'Theo lịch', tone: 'success' },
  POSE: { label: 'Từ AI Pose', tone: 'accent' },
  AI: { label: 'Tập với AI', tone: 'accent' },
};

/** The plan and day written by a live session ("Phiên tập từ "X" — Thứ Sáu: Y"), if any. */
export function sessionTitle(notes?: string) {
  const match = /^Phiên tập từ "(.+)" — (.+)$/m.exec(notes ?? '');
  return match ? `${match[1]} · ${match[2]}` : undefined;
}

/** The user's own notes, without the lines a live session writes on its own. */
export function userNotes(notes?: string) {
  return (notes ?? '').split('\n').filter(line => !/^Phiên tập từ "/.test(line) && !/^PR mới: /.test(line)).join('\n').trim();
}

export const formatNumber = (value: number) => value.toLocaleString('vi-VN', { maximumFractionDigits: 1 });
