import type { Log } from '../progress/types';

export const FORM_LABEL: Record<string, { label: string; tone: 'success' | 'muted' }> = {
  ASSESSED: { label: 'Đã nhận xét tư thế', tone: 'success' },
  INSUFFICIENT_EVIDENCE: { label: 'Chưa đủ dữ liệu tư thế', tone: 'muted' },
  UNSUPPORTED: { label: 'Chỉ đếm rep', tone: 'muted' },
};
export const repsOf = (log: Log) => log.aiSummary?.repCount ?? log.sets.reduce((sum, set) => sum + (set.repetitions ?? 0), 0);
export const nameOf = (log: Log) => log.sets[0]?.exerciseNameVi ?? 'Bài tập';
