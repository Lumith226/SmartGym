'use client';

import * as React from 'react';
import type { ExerciseHistoryStats } from '../active-workout-session';
import { apiJson } from './programs-api';

type ProgressLogItem = {
  id: string;
  performedAt: string;
  sets: { exerciseId: string; repetitions?: number; durationSeconds?: number; weightKg?: number }[];
};

export type TrainingHistory = {
  /** Last and best results per exercise (logs come newest first). */
  historyMap: Record<string, ExerciseHistoryStats>;
  /** Exercises logged in the last seven days. */
  recentExerciseIds: Set<string>;
  /** Template the user's goal recommends (Công cụ → TDEE), and its activity factor. */
  goal: { recommendedTemplateId: string; activityFactor: number } | null;
  reload: () => void;
};

export function buildHistory(logs: ProgressLogItem[]) {
  const historyMap: Record<string, ExerciseHistoryStats> = {};
  const weekAgo = Date.now() - 7 * 86_400_000;
  const recentExerciseIds = new Set<string>();
  for (const log of logs) {
    const thisWeek = Date.parse(log.performedAt) >= weekAgo;
    const volume = new Map<string, number>();
    for (const s of log.sets ?? []) {
      if (thisWeek) recentExerciseIds.add(s.exerciseId);
      const cur = historyMap[s.exerciseId] ?? { maxWeightKg: 0, maxReps: 0, maxSessionVolume: 0 };
      if (cur.lastReps === undefined && typeof s.repetitions === 'number') cur.lastReps = s.repetitions;
      if (cur.lastWeightKg === undefined && typeof s.weightKg === 'number') cur.lastWeightKg = s.weightKg;
      if (cur.lastDurationSeconds === undefined && typeof s.durationSeconds === 'number' && s.repetitions === undefined) cur.lastDurationSeconds = s.durationSeconds;
      if (typeof s.weightKg === 'number' && s.weightKg > cur.maxWeightKg) cur.maxWeightKg = s.weightKg;
      if (typeof s.repetitions === 'number' && s.repetitions > cur.maxReps) cur.maxReps = s.repetitions;
      volume.set(s.exerciseId, (volume.get(s.exerciseId) ?? 0) + (s.repetitions ?? 0) * Math.max(0, s.weightKg ?? 0));
      historyMap[s.exerciseId] = cur;
    }
    for (const [id, v] of volume) if (v > historyMap[id].maxSessionVolume) historyMap[id].maxSessionVolume = v;
  }
  return { historyMap, recentExerciseIds };
}

/** The user's recent logs and goal, read from Progress. Missing data leaves the defaults. */
export function useTrainingHistory(): TrainingHistory {
  const [state, setState] = React.useState<Omit<TrainingHistory, 'reload'>>({ historyMap: {}, recentExerciseIds: new Set(), goal: null });
  const [tick, setTick] = React.useState(0);
  React.useEffect(() => {
    let cancelled = false;
    void Promise.all([
      apiJson<{ items: ProgressLogItem[] }>('/api/v1/progress/logs?limit=30'),
      apiJson<{ goal: { recommendedTemplateId?: string; activityFactor?: number } | null }>('/api/v1/progress/metrics/goal'),
    ]).then(([logs, goal]) => {
      if (cancelled) return;
      const built = logs.ok && Array.isArray(logs.data?.items) ? buildHistory(logs.data.items) : { historyMap: {}, recentExerciseIds: new Set<string>() };
      const g = goal.ok ? goal.data?.goal : null;
      setState({ ...built, goal: g?.recommendedTemplateId ? { recommendedTemplateId: g.recommendedTemplateId, activityFactor: Number(g.activityFactor) || 1.55 } : null });
    });
    return () => { cancelled = true; };
  }, [tick]);
  const reload = React.useCallback(() => setTick(t => t + 1), []);
  return { ...state, reload };
}
