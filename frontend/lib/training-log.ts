export interface MeasuredSet {
  weightKg: number; reps: number; durationSeconds: number; isDuration: boolean;
}

/** Validate observations; never replace invalid measurements with a planned/default value. */
export function measuredSetError(set: MeasuredSet): string | null {
  if (!Number.isFinite(set.weightKg) || set.weightKg < 0 || set.weightKg > 1000) return 'Mức tạ phải từ 0 đến 1000 kg.';
  if (set.isDuration) {
    if (!Number.isInteger(set.durationSeconds) || set.durationSeconds < 1 || set.durationSeconds > 14400) return 'Thời lượng hiệp phải là số nguyên từ 1 đến 14400 giây.';
  } else if (!Number.isInteger(set.reps) || set.reps < 1 || set.reps > 500) return 'Số lần phải là số nguyên từ 1 đến 500.';
  return null;
}

export function measuredSetPayload(set: MeasuredSet) {
  const error = measuredSetError(set);
  if (error) throw new Error(error);
  return { ...(set.isDuration ? { durationSeconds: set.durationSeconds } : { repetitions: set.reps }), weightKg: set.weightKg };
}
