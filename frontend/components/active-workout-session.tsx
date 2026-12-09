'use client';

import * as React from 'react';
import Link from 'next/link';
import { confirmDialog } from './ui/confirm-dialog';
import {
  Award,
  Camera,
  Check,
  Clock,
  ExternalLink,
  Loader2,
  Pause,
  Play,
  Plus,
  SkipForward,
  Timer,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { cn } from '../lib/utils';
import { measuredSetError, measuredSetPayload } from '../lib/training-log';
import { SessionFocus } from './session-focus';
import dynamic from 'next/dynamic';

const PoseStudio = dynamic(() => import('./pose-studio').then(m => m.PoseStudio), { ssr: false, loading: () => <p className="p-6 text-center text-sm">Đang mở camera…</p> });
type CameraResult = { reps: number; aiSummary: Record<string, unknown> };

export type ActiveExerciseInput = {
  exerciseId: string;
  slug: string;
  nameVi: string;
  sets: number;
  targetReps?: number;
  targetDurationSeconds?: number;
  targetWeightKg?: number;
  restSeconds: number;
};

export type ExerciseHistoryStats = {
  lastReps?: number;
  lastWeightKg?: number;
  lastDurationSeconds?: number;
  maxWeightKg: number;
  maxReps: number;
  maxSessionVolume: number;
};

type LiveSet = {
  id: string;
  weightKg: number;
  reps: number;
  durationSeconds: number;
  isDuration: boolean;
  done: boolean;
  skipped?: boolean;
  /** What the camera saw in this set. */
  ai?: Record<string, unknown>;
  /** Seconds a repetition set ran. */
  timeSeconds?: number;
};

type LiveExercise = ActiveExerciseInput & {
  liveSets: LiveSet[];
};

function formatClock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function newKey(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${rand}`.slice(0, 120);
}

export function ActiveWorkoutSession({
  templateTitle,
  dayLabel,
  dayTitle,
  exercises,
  historyMap,
  poseLinks = {},
  images = {},
  ownerId,
  storageKey,
  occurrenceId,
  onClose,
  onSaved,
}: {
  templateTitle: string;
  dayLabel: string;
  dayTitle: string;
  exercises: ActiveExerciseInput[];
  historyMap: Record<string, ExerciseHistoryStats>;
  poseLinks?: Record<string, string>;
  /** Exercise id → pose pictures, and whether it is done with weights. */
  images?: Record<string, { frames: string[]; weighted: boolean }>;
  ownerId: string;
  storageKey?: string;
  occurrenceId?: string;
  onClose: () => void;
  onSaved: (logId: string, exerciseIds: string[]) => void;
}) {
  const draftKey = `smartgym:workout:${ownerId}:${occurrenceId ?? storageKey ?? templateTitle + ':' + dayLabel}`;
  const fingerprint = JSON.stringify(exercises);
  const [resume] = React.useState(() => {
    try {
      const value = JSON.parse(localStorage.getItem(draftKey) ?? 'null');
      if (value?.fingerprint !== fingerprint || Date.now() - value.savedAt > 86400000 || !Array.isArray(value.liveExercises) || value.liveExercises.length !== exercises.length) return null;
      if (!value.liveExercises.every((ex:LiveExercise,i:number)=>ex.exerciseId===exercises[i].exerciseId && Array.isArray(ex.liveSets) && ex.liveSets.length>0 && ex.liveSets.length<=200)) return null;
      return value as {liveExercises:LiveExercise[];sessionKey:string;logKey:string;performedAt:string;elapsedSec:number;paused:boolean;restLeft:number;restTotal:number;notes:string;rpe:number;phase:'active'|'summary';frozenLog:string|null;current?:number};
    } catch { return null; }
  });
  const sessionCreateKey = React.useRef(resume?.sessionKey ?? newKey('workout-session'));
  const logCreateKey = React.useRef(resume?.logKey ?? newKey('active-session'));
  const performedAt = React.useRef(resume?.performedAt ?? new Date().toISOString());
  const saveActive = React.useRef(false);
  const frozenLog = React.useRef<string | null>(resume?.frozenLog ?? null);
  const serverVersion = React.useRef<number | null>(null);
  const serverSession = React.useRef<{id:string;status:string}|null>(null);
  const sessionQueue = React.useRef<Promise<void>>(Promise.resolve());
  const [liveExercises, setLiveExercises] = React.useState<LiveExercise[]>(() =>
    resume?.liveExercises.map(ex=>({...ex,liveSets:ex.liveSets.map(s=>({...s,weightKg:s.weightKg??NaN,reps:s.reps??NaN,durationSeconds:s.durationSeconds??NaN}))})) ?? exercises.map((ex, idx) => {
      const prev = historyMap[ex.exerciseId];
      const isDuration = Boolean(ex.targetDurationSeconds && !ex.targetReps);
      return {
        ...ex,
        liveSets: Array.from({ length: Math.max(1, ex.sets) }, (_, sIdx) => ({
          id: `${idx}-${sIdx}-${Math.random().toString(36).slice(2, 6)}`,
          weightKg: ex.targetWeightKg ?? prev?.lastWeightKg ?? 0,
          reps: ex.targetReps ?? prev?.lastReps ?? 10,
          durationSeconds: ex.targetDurationSeconds ?? prev?.lastDurationSeconds ?? 45,
          isDuration,
          done: false,
        })),
      };
    }),
  );

  // Create a durable Workout Session when this modal is tied to a materialized occurrence.
  React.useEffect(() => {
    if (!occurrenceId) {
      setSessionNotice('Buổi tập nhanh — kết quả vẫn được lưu vào kết quả tập.');
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/v1/workout-sessions', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-smartgym-csrf': '1', 'idempotency-key': sessionCreateKey.current }, body: JSON.stringify({ occurrenceId }) });
        const body = await res.json().catch(() => null);
        if (!res.ok || !body?.id) throw new Error(body?.code ?? String(res.status));
        // A create retry can replay an older representation. Read the current version before transitions.
        const fresh=await fetch(`/api/v1/workout-sessions/${body.id}`,{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(16000)});
        const current=fresh.ok?await fresh.json():body;
        if (!cancelled) { serverSession.current={id:current.id,status:current.status};serverVersion.current = current.version; setSessionStatus(current.status); setPaused(current.status === 'PAUSED'); setSessionNotice('Đã đồng bộ buổi tập.'); }
      } catch { if (!cancelled) setSessionNotice('Không đồng bộ được buổi tập; kết quả tập vẫn được lưu an toàn.'); }
      finally { if(!cancelled)setStarting(false); }
    })();
    return () => { cancelled = true; };
  }, [occurrenceId]);

  // Elapsed workout timer
  const [elapsedSec, setElapsedSec] = React.useState(resume?.elapsedSec ?? 0);
  const [paused, setPaused] = React.useState(resume?.paused ?? false);

  // Rest countdown timer
  const [restLeft, setRestLeft] = React.useState<number>(resume?.restLeft ?? 0);
  const [restTotal, setRestTotal] = React.useState<number>(resume?.restTotal ?? 0);
  const [restFinishedFlash, setRestFinishedFlash] = React.useState(false);

  // Phase: active -> summary -> saved
  const [phase, setPhase] = React.useState<'active' | 'summary' | 'saved'>(resume?.phase ?? 'active');
  // The AI room (opened in another tab) hands its results to this session through localStorage.
  const handoffKey = draftKey.replace(/[^A-Za-z0-9:_-]/g, '_').slice(0, 160);
  const handoffStore = 'smartgym:aihandoff:' + handoffKey;
  type AiEntry = { key: string; catalogId: string; reps: number; savedAt: number; applied: boolean; aiSummary: Record<string, unknown> };
  const readHandoff = React.useCallback((): AiEntry[] => {
    try { return (JSON.parse(localStorage.getItem(handoffStore) ?? '[]') as AiEntry[]).filter(e => Date.now() - e.savedAt < 12 * 3600_000); } catch { return []; }
  }, [handoffStore]);
  React.useEffect(() => {
    const apply = () => {
      const entries = readHandoff().filter(e => !e.applied);
      if (!entries.length || phase !== 'active') return;
      setLiveExercises(prev => prev.map(ex => {
        const mine = entries.filter(e => e.catalogId === ex.exerciseId);
        if (!mine.length) return ex;
        let sets = ex.liveSets;
        for (const e of mine) {
          const at = sets.findIndex(s => !s.done && !s.isDuration);
          const filled = at >= 0 ? sets.map((s, i) => (i === at ? { ...s, reps: e.reps, done: true, ai: e.aiSummary } : s))
            : [...sets, { id: newKey('set'), weightKg: sets[sets.length - 1]?.weightKg ?? 0, reps: e.reps, durationSeconds: 0, isDuration: false, done: true }];
          sets = filled;
        }
        return { ...ex, liveSets: sets };
      }));
      try { localStorage.setItem(handoffStore, JSON.stringify(readHandoff().map(e => ({ ...e, applied: true })))); } catch { /* storage unavailable */ }
    };
    apply();
    window.addEventListener('storage', apply);
    window.addEventListener('focus', apply);
    return () => { window.removeEventListener('storage', apply); window.removeEventListener('focus', apply); };
  }, [readHandoff, handoffStore, phase]);
  const [rpe, setRpe] = React.useState<number>(resume?.rpe ?? 0);
  const [notes, setNotes] = React.useState<string>(resume?.notes ?? '');
  const [saving, setSaving] = React.useState(false);
  const [saveError, setSaveError] = React.useState<string | null>(null);
  const [savedLogId, setSavedLogId] = React.useState<string | null>(null);
  const [sessionId, setSessionId] = React.useState<string | null>(null);
  const [sessionVersion, setSessionVersion] = React.useState<number | null>(null);
  const [sessionNotice, setSessionNotice] = React.useState<string | null>(null);
  const [sessionStatus, setSessionStatus] = React.useState<string>('');
  const [starting,setStarting]=React.useState(Boolean(occurrenceId));
  const terminalSession = ['COMPLETED','PARTIALLY_COMPLETED','SKIPPED'].includes(sessionStatus);
  // The exercise on screen is part of the draft, so leaving and coming back lands on it.
  const [current, setCurrent] = React.useState(() => resume?.current !== undefined && liveExercises[resume.current] ? resume.current : Math.max(0, liveExercises.findIndex(ex => ex.liveSets.some(s => !s.done && !s.skipped))));
  React.useEffect(() => {
    try {
      if (phase === 'saved' || terminalSession) { localStorage.removeItem(draftKey); return; }
      localStorage.setItem(draftKey, JSON.stringify({fingerprint,savedAt:Date.now(),liveExercises,sessionKey:sessionCreateKey.current,logKey:logCreateKey.current,performedAt:performedAt.current,elapsedSec,paused,restLeft,restTotal,notes,rpe,phase,frozenLog:frozenLog.current,current}));
    } catch { /* Browser storage can be unavailable; the open session remains usable. */ }
  },[draftKey,fingerprint,liveExercises,elapsedSec,paused,restLeft,restTotal,notes,rpe,phase,saving,terminalSession,current]);
  React.useEffect(() => {
    if (phase === 'saved' || !liveExercises.some(ex=>ex.liveSets.some(s=>s.done))) return;
    const warn=(event:BeforeUnloadEvent)=>event.preventDefault();
    window.addEventListener('beforeunload',warn);
    return()=>window.removeEventListener('beforeunload',warn);
  },[phase,liveExercises]);

  // Elapsed timer effect
  React.useEffect(() => {
    if (paused || phase !== 'active') return;
    const started=Date.now(),base=elapsedSec;
    const t = setInterval(() => setElapsedSec(base+Math.floor((Date.now()-started)/1000)), 1000);
    return () => clearInterval(t);
  }, [paused, phase]);

  // Rest timer: measured against the clock, so a background tab does not fall behind.
  const audio = React.useRef<AudioContext | null>(null);
  const signal = React.useCallback(() => {
    navigator.vibrate?.([200, 100, 200]);
    const ctx = audio.current;
    if (!ctx) return;
    const tone = ctx.createOscillator();
    tone.frequency.value = 880;
    tone.connect(ctx.destination);
    tone.start();
    tone.stop(ctx.currentTime + 0.35);
  }, []);
  React.useEffect(() => {
    if (paused || restLeft <= 0 || phase !== 'active') return;
    const started = Date.now();
    const t = setTimeout(() => {
      const next = Math.max(0, restLeft - Math.max(1, Math.round((Date.now() - started) / 1000)));
      setRestLeft(next);
      if (next === 0) { setRestFinishedFlash(true); setTimeout(() => setRestFinishedFlash(false), 4000); signal(); }
    }, 1000);
    return () => clearTimeout(t);
  }, [restLeft, phase, paused, signal]);

  // Keep the screen on while training (ignored where unsupported).
  React.useEffect(() => {
    if (phase !== 'active') return;
    let lock: WakeLockSentinel | undefined, stopped = false;
    const acquire = () => {
      if (document.visibilityState !== 'visible') return;
      navigator.wakeLock?.request('screen').then(l => { if (stopped) void l.release(); else lock = l; }).catch(() => undefined);
    };
    acquire();
    document.addEventListener('visibilitychange', acquire);
    return () => { stopped = true; document.removeEventListener('visibilitychange', acquire); void lock?.release().catch(() => undefined); };
  }, [phase]);

  // One exercise at a time by default; the full table stays available.
  const [view, setView] = React.useState<'focus' | 'list'>('focus');
  // Computed live stats
  const totals = React.useMemo(() => {
    let totalSets = 0;
    let doneSets = 0;
    let totalReps = 0;
    let totalDurationSeconds = 0;
    let doneExercises = 0;
    let totalVolumeKg = 0;
    const prList: { exerciseId: string; nameVi: string; reason: string }[] = [];

    for (const ex of liveExercises) {
      totalSets += ex.liveSets.length;
      let exMaxWeight = 0;
      let exMaxReps = 0;
      let exVolume = 0;
      let exDoneCount = 0;

      for (const s of ex.liveSets) {
        if (!s.done) continue;
        doneSets += 1;
        if(s.isDuration)totalDurationSeconds += s.durationSeconds;
        exDoneCount += 1;
        if (!s.isDuration) {
          totalReps += s.reps;
          const vol = s.reps * Math.max(0, s.weightKg);
          totalVolumeKg += vol;
          exVolume += vol;
          if (s.weightKg > exMaxWeight) exMaxWeight = s.weightKg;
          if (s.reps > exMaxReps) exMaxReps = s.reps;
        }
      }

      if (exDoneCount > 0) {
        doneExercises += 1;
        const prev = historyMap[ex.exerciseId];
        if (prev) {
          if (exMaxWeight > 0 && exMaxWeight > prev.maxWeightKg) {
            prList.push({
              exerciseId: ex.exerciseId,
              nameVi: ex.nameVi,
              reason: `Mức tạ cao nhất mới: ${exMaxWeight} kg (trước: ${prev.maxWeightKg} kg)`,
            });
          } else if (exVolume > 0 && exVolume > prev.maxSessionVolume) {
            prList.push({
              exerciseId: ex.exerciseId,
              nameVi: ex.nameVi,
              reason: `Tổng khối lượng mới: ${Math.round(exVolume)} kg (trước: ${Math.round(prev.maxSessionVolume)} kg)`,
            });
          } else if (exMaxReps > 0 && prev.maxReps > 0 && exMaxReps > prev.maxReps) {
            prList.push({
              exerciseId: ex.exerciseId,
              nameVi: ex.nameVi,
              reason: `Số rep cao nhất mới: ${exMaxReps} lần (trước: ${prev.maxReps} lần)`,
            });
          }
        }
      }
    }

    return { totalSets, doneSets, totalReps, totalDurationSeconds, totalVolumeKg, doneExercises, prList };
  }, [liveExercises, elapsedSec, historyMap]);

  function updateServerSession(status: 'PAUSED' | 'STARTED' | 'COMPLETED' | 'PARTIALLY_COMPLETED' | 'ABANDONED'): Promise<void> {
    const next = sessionQueue.current.catch(() => undefined).then(async () => {
      if (!serverSession.current || serverVersion.current === null) return;
      if(serverSession.current.status===status)return;
      const res = await fetch(`/api/v1/workout-sessions/${serverSession.current.id}`, { method: 'PATCH', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-smartgym-csrf': '1', 'if-match': `"v${serverVersion.current}"` }, body: JSON.stringify({ status }) });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.version) throw new Error(body?.code ?? String(res.status));
      serverVersion.current = body.version;
      serverSession.current.status=body.status;
      setSessionStatus(body.status);
      setSessionVersion(body.version);
    });
    sessionQueue.current = next;
    return next;
  }

  function updateSet(exIdx: number, setId: string, patch: Partial<LiveSet>) {
    setLiveExercises(prev =>
      prev.map((ex, i) =>
        i !== exIdx
          ? ex
          : {
              ...ex,
              liveSets: ex.liveSets.map(s => (s.id === setId ? { ...s, ...patch } : s)),
            },
      ),
    );
  }

  function toggleSetDone(exIdx: number, setId: string) {
    const ex = liveExercises[exIdx];
    const target = ex?.liveSets.find(s => s.id === setId);
    if (!ex || !target) return;
    const error = measuredSetError(target);
    if (!target.done && error) { setSaveError(ex.nameVi + ': ' + error); return; }
    setSaveError(null);
    const nextDone = !target.done;
    updateSet(exIdx, setId, { done: nextDone, skipped: false });
    if (nextDone && paused) { setPaused(false); void updateServerSession('STARTED').catch(() => setSessionNotice('Chưa đồng bộ được trạng thái buổi tập.')); }
    try { audio.current ??= new AudioContext(); } catch { /* no sound on this device */ }
    if (nextDone && ex.restSeconds > 0) {
      setRestTotal(ex.restSeconds);
      setRestLeft(ex.restSeconds);
      setRestFinishedFlash(false);
    }
  }

  function addSet(exIdx: number) {
    setLiveExercises(prev =>
      prev.map((ex, i) => {
        if (i !== exIdx) return ex;
        const last = ex.liveSets[ex.liveSets.length - 1];
        return {
          ...ex,
          liveSets: [
            ...ex.liveSets,
            {
              id: `${exIdx}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
              weightKg: last?.weightKg ?? 0,
              reps: last?.reps ?? ex.targetReps ?? 10,
              durationSeconds: last?.durationSeconds ?? ex.targetDurationSeconds ?? 45,
              isDuration: last?.isDuration ?? Boolean(ex.targetDurationSeconds && !ex.targetReps),
              done: false,
            },
          ],
        };
      }),
    );
  }

  function removeSet(exIdx: number, setId: string) {
    setLiveExercises(prev =>
      prev.map((ex, i) =>
        i !== exIdx || ex.liveSets.length <= 1
          ? ex
          : { ...ex, liveSets: ex.liveSets.filter(s => s.id !== setId) },
      ),
    );
  }

  // Camera counting inside the session, for the exercise it was switched on for.
  const [camera, setCamera] = React.useState<string | null>(null);
  const shown = liveExercises[current];
  const cameraSet = shown?.liveSets.find(s => !s.done && !s.skipped);
  const cameraOpen = phase === 'active' && view === 'focus' && camera !== null && camera === shown?.exerciseId && restLeft === 0 && Boolean(cameraSet) && !cameraSet?.isDuration;
  const applyCamera = React.useRef<(result: CameraResult) => void>(() => {});
  applyCamera.current = result => {
    if (!cameraSet) return;
    updateSet(current, cameraSet.id, { reps: result.reps, ai: result.aiSummary, timeSeconds: Number(result.aiSummary.activeSeconds) || undefined });
    toggleSetDone(current, cameraSet.id);
  };
  const onCameraResult = React.useCallback((result: CameraResult) => applyCamera.current(result), []);

  async function finish() {
    // Finishing with sets left is allowed (logged as partly done), but never by accident.
    if (totals.doneSets < totals.totalSets) {
      const ok = await confirmDialog({
        title: totals.doneSets === 0 ? 'Kết thúc khi chưa hoàn thành hiệp nào?' : 'Kết thúc buổi tập sớm?',
        description: totals.doneSets === 0
          ? 'Bạn chưa đánh dấu hiệp nào nên sẽ không có kết quả để lưu.'
          : `Bạn mới xong ${totals.doneSets}/${totals.totalSets} hiệp. Buổi tập sẽ được ghi là hoàn thành một phần.`,
        confirmLabel: 'Kết thúc buổi tập',
        cancelLabel: 'Tiếp tục tập',
      });
      if (!ok) return;
    }
    setRestLeft(0);
    setPhase('summary');
  }

  async function discard() {
    const ok = await confirmDialog({ title: 'Bỏ buổi tập này?', description: 'Các hiệp đã đánh dấu sẽ bị xóa và không lưu vào Kết quả tập.', confirmLabel: 'Bỏ buổi tập', cancelLabel: 'Ở lại', variant: 'destructive' });
    if (!ok) return;
    try { await updateServerSession('ABANDONED'); }
    catch { setSaveError('Chưa bỏ được buổi tập. Hãy thử lại.'); return; }
    onClose();
    // After closing: the draft effect must not write it back.
    setTimeout(() => { try { localStorage.removeItem(draftKey); localStorage.removeItem(handoffStore); } catch { /* storage unavailable */ } }, 0);
  }

  async function handleSaveWorkout() {
    if (saveActive.current || starting || terminalSession) return;
    saveActive.current = true;
    setSaving(true);
    setSaveError(null);
    try {
      const setsPayload: {
        exerciseId: string;
        ordinal: number;
        repetitions?: number;
        durationSeconds?: number;
        weightKg?: number;
        rpe?: number;
      }[] = [];
      const ordinalByEx = new Map<string, number>();
      const completedExIds = new Set<string>();
      const aiResults: { exerciseId: string; ordinal: number; summary: Record<string, unknown> }[] = [];

      // Planned sets are never evidence that the user performed them.
      for (const ex of liveExercises) {
        for (const s of ex.liveSets) {
          if (!s.done) continue;
          const error = measuredSetError(s);
          if (error) { setSaveError(ex.nameVi + ': ' + error); return; }
          const ord = (ordinalByEx.get(ex.exerciseId) ?? 0) + 1;
          ordinalByEx.set(ex.exerciseId, ord);
          completedExIds.add(ex.exerciseId);
          if (s.ai) aiResults.push({ exerciseId: ex.exerciseId, ordinal: ord, summary: s.ai });
          setsPayload.push({
            exerciseId: ex.exerciseId,
            ordinal: ord,
            ...measuredSetPayload(s),
            ...(!s.isDuration && s.timeSeconds ? { durationSeconds: s.timeSeconds } : {}),
            ...(rpe ? { rpe } : {}),
          });
        }
      }

      if (setsPayload.length === 0) {
        setSaveError('Cần ít nhất 1 hiệp tập để lưu kết quả tập.');
        setSaving(false);
        return;
      }

      if (setsPayload.length > 200) { setSaveError('Một kết quả tập tối đa 200 hiệp. Hãy chia thành các buổi riêng.'); return; }
      const fullNotes = [
        `Phiên tập từ "${templateTitle}" — ${dayLabel}: ${dayTitle}`,
        totals.prList.length > 0 ? `PR mới: ${totals.prList.map(p => p.nameVi).join(', ')}` : '',
        notes.trim(),
      ]
        .filter(Boolean)
        .join('\n')
        .slice(0, 2000);

      // The AI result of this session (the exercise counted most reps) rides along with the one log.
      const ai = readHandoff().filter(e => e.applied && completedExIds.has(e.catalogId)).sort((a, b) => b.reps - a.reps)[0];
      frozenLog.current ??= JSON.stringify({
        performedAt: performedAt.current, ...(occurrenceId ? { occurrenceId } : {}), ...(ai ? { aiSummary: ai.aiSummary } : {}),
        durationSeconds: Math.max(1, Math.min(14400, elapsedSec)), notes: fullNotes, sets: setsPayload,
 ...(aiResults.length ? { aiResults } : {}),
      });
      const res = await fetch('/api/v1/progress/logs', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'content-type': 'application/json',
          'x-smartgym-csrf': '1',
          'idempotency-key': logCreateKey.current,
        },
        body: frozenLog.current,
      });

      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.id) {
        if ([400, 403, 422].includes(res.status)) { frozenLog.current = null; logCreateKey.current = newKey('active-session'); }
        setSaveError(`Không thể lưu kết quả tập (${body?.code ?? res.status}). Hãy thử lại.`);
        return;
      }

      // A separate session update must not turn a durable log into a failed save.
      try { if (paused) await updateServerSession('STARTED'); await updateServerSession(totals.doneSets < totals.totalSets ? 'PARTIALLY_COMPLETED' : 'COMPLETED'); }
      catch { setSessionNotice('Kết quả tập đã lưu. Trạng thái hoàn thành buổi tập chưa đồng bộ.'); }
      try { localStorage.removeItem(handoffStore); } catch { /* storage unavailable */ }
      setSavedLogId(body.id);
      setPhase('saved');
      onSaved(body.id, [...completedExIds]);
    } catch {
      setSaveError('Chưa xác nhận được kết quả lưu. Khi thử lại, hệ thống gửi nguyên kết quả đã chốt để tránh kết quả tập trùng.');
    } finally {
      saveActive.current = false;
      setSaving(false);
    }
  }

  if (terminalSession && phase !== 'saved') return <div role="dialog" aria-modal="true" aria-label="Buổi tập đã kết thúc" className="fixed inset-0 z-50 grid place-items-center bg-background/95 p-6"><section className="max-w-lg space-y-4 rounded-xl border border-border bg-card p-6"><h2 className="text-xl font-bold">Buổi tập này đã kết thúc</h2><p>Kết quả đã được ghi nhận trước đó. Mở kết quả tập để xem hoặc chỉnh kết quả; không cần tạo thêm kết quả tập cho cùng buổi.</p><Link className="inline-flex min-h-11 items-center rounded-lg bg-primary px-4 font-semibold text-primary-foreground" href="/ket-qua-tap">Xem kết quả tập</Link><button className="ml-3 min-h-11 px-4" onClick={onClose}>Đóng</button></section></div>;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Phiên tập trực tiếp: ${dayTitle}`}
      className="fixed inset-0 z-50 flex flex-col bg-background"
    >
      {saveError && phase === 'active' && <p role="alert" className="border-b border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{saveError}</p>}
      {/* TOP STICKY BAR */}
      <header className="sticky top-0 z-20 border-b border-border bg-card/95 backdrop-blur">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="rounded bg-primary/20 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-primary-ink dark:text-primary">
                Buổi tập
              </span>
              <span className="font-mono text-xs text-muted-foreground">{dayLabel}</span>
            </div>
            <h2 className="truncate text-base font-bold text-foreground">{dayTitle}</h2>
          </div>

          <div className="flex items-center gap-3">
            {sessionNotice && <span className="hidden max-w-56 truncate text-[11px] text-muted-foreground sm:inline">{sessionNotice}</span>}
            <span className="hidden rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 sm:inline-flex dark:text-emerald-300">
              {phase === 'active' ? (paused ? 'Đang tạm dừng' : 'Đang tập') : phase === 'summary' ? 'Sẵn sàng lưu' : 'Đã lưu'}
            </span>
            {/* Live Clock */}
            <div className="flex items-center gap-1.5 rounded-[4px] border border-border bg-background px-2.5 py-1.5 font-mono text-xs font-bold tabular-nums text-foreground">
              <Clock size={13} className="text-primary" />
              <span>{formatClock(elapsedSec)}</span>
              {phase === 'active' && (
                <button
                  type="button"
                  disabled={starting}
                  onClick={() => { const next = !paused; setPaused(next); void updateServerSession(next ? 'PAUSED' : 'STARTED').catch(() => setSessionNotice('Chưa đồng bộ được trạng thái tạm dừng.')); }}
                  aria-label={paused ? 'Tiếp tục đồng hồ' : 'Tạm dừng đồng hồ'}
                  className="ml-1 text-muted-foreground hover:text-foreground"
                >
                  {paused ? <Play size={12} /> : <Pause size={12} />}
                </button>
              )}
            </div>

            {phase === 'active' && (
              <button
                type="button"
                onClick={() => void finish()}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[4px] bg-primary px-4 text-xs font-bold text-primary-foreground transition-colors hover:bg-primary/85"
              >
                <Check size={14} strokeWidth={3} />
                <span>Hoàn thành buổi tập</span>
              </button>
            )}

            <button
              type="button"
              onClick={async () => {
                if (saving) return;
                if (phase !== 'saved' && totals.doneSets > 0) {
                  const ok = await confirmDialog({
                    title: 'Đóng phiên tập chưa lưu?',
                    description: 'Số liệu được giữ trên thiết bị này trong 24 giờ để bạn mở lại và tập tiếp.',
                    confirmLabel: 'Đóng phiên',
                    cancelLabel: 'Ở lại',
                  });
                  if (!ok) return;
                }
                onClose();
              }}
              aria-label="Đóng phiên tập"
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[4px] border border-border text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* LIVE PROGRESS & REST TIMER SUB-BAR */}
        {phase === 'active' && (
          <div className="border-t border-border/60 bg-muted/30">
            <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs">
              <div className="flex items-center gap-4 font-mono text-[11px] text-muted-foreground">
                <span>
                  Hiệp: <strong className="text-foreground">{totals.doneSets}/{totals.totalSets}</strong>
                </span>
                <span>
                  Khối lượng: <strong className="text-foreground">{totals.totalVolumeKg > 0 ? Math.round(totals.totalVolumeKg) + ' kg' : '—'}</strong>
                </span>
                <span>
                  Số lần: <strong className="text-foreground">{totals.totalReps}</strong>
                </span>
              </div>

              {restLeft > 0 ? (
                <div className="flex items-center gap-2 rounded-[4px] bg-primary/15 px-3 py-1 font-mono text-xs font-bold text-primary-ink dark:text-primary">
                  <Timer size={14} className="animate-pulse" />
                  <span>Nghỉ: {formatClock(restLeft)}</span>
                  <button
                    type="button"
                    onClick={() => setRestLeft(r => Math.max(0, r - 15))}
                    className="rounded border border-current/30 px-1.5 py-0.5 text-[10px] hover:bg-black/10"
                  >
                    -15s
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRestLeft(r => r + 15);
                      setRestTotal(t => Math.max(t, restLeft + 15));
                    }}
                    className="rounded border border-current/30 px-1.5 py-0.5 text-[10px] hover:bg-black/10"
                  >
                    +15s
                  </button>
                  <button
                    type="button"
                    onClick={() => setRestLeft(0)}
                    aria-label="Bỏ qua thời gian nghỉ"
                    className="inline-flex items-center gap-0.5 rounded bg-black/10 px-1.5 py-0.5 text-[10px] hover:bg-black/20"
                  >
                    <SkipForward size={11} />
                    <span>Bỏ qua</span>
                  </button>
                </div>
              ) : restFinishedFlash ? (
                <span className="rounded-[4px] bg-emerald-500/20 px-3 py-1 font-mono text-xs font-bold text-emerald-700 dark:text-emerald-300">
                  Hết giờ nghỉ — Sẵn sàng hiệp tiếp theo!
                </span>
              ) : (
                <span className="font-mono text-[11px] text-muted-foreground">
                  Tick ✓ sau mỗi hiệp để tự động chạy đồng hồ nghỉ
                </span>
              )}
            </div>
            {restLeft > 0 && restTotal > 0 && (
              <div className="h-1 w-full bg-border">
                <div
                  className="h-full bg-primary transition-all duration-1000"
                  style={{ width: `${Math.min(100, (restLeft / restTotal) * 100)}%` }}
                />
              </div>
            )}
          </div>
        )}
      </header>

      {/* MAIN SCROLLABLE CONTENT */}
      <main className="flex-1 overflow-y-auto px-4 py-6">
        <div className="mx-auto max-w-4xl space-y-5">
          {phase === 'active' && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button type="button" className="min-h-9 cursor-pointer rounded-lg border border-border px-3 text-xs font-semibold text-foreground hover:bg-muted" onClick={() => setView(view === 'focus' ? 'list' : 'focus')}>
                {view === 'focus' ? 'Xem cả danh sách' : 'Tập từng bài'}
              </button>
              <button type="button" disabled={starting} className="min-h-9 cursor-pointer px-2 text-xs font-semibold text-muted-foreground hover:text-destructive" onClick={() => void discard()}>Bỏ buổi tập</button>
            </div>
          )}
          {phase === 'active' && view === 'focus' && liveExercises[current] && (() => {
            const ex = liveExercises[current];
            const prev = historyMap[ex.exerciseId];
            return <SessionFocus held={cameraOpen} onCamera={poseLinks[ex.exerciseId] ? () => { setRestLeft(0); setCamera(ex.exerciseId); } : undefined} storageKey={draftKey + ':set'} exercises={liveExercises} current={current} onCurrent={setCurrent}
              previous={prev ? prev.lastDurationSeconds ? `${prev.lastDurationSeconds}s` : `${prev.lastWeightKg ? prev.lastWeightKg + 'kg × ' : ''}${prev.lastReps ?? 0} lần` : 'chưa có'}
              frames={images[ex.exerciseId]?.frames ?? []}
              paused={paused} onPause={next => { if (next === paused) return; setPaused(next); void updateServerSession(next ? 'PAUSED' : 'STARTED').catch(() => setSessionNotice('Chưa đồng bộ được trạng thái tạm dừng.')); }}
              restLeft={restLeft} onRest={delta => { setRestLeft(r => Math.max(0, r + delta)); if (delta > 0) setRestTotal(t => Math.max(t, restLeft + delta)); }} onSkipRest={() => setRestLeft(0)}
              onPatch={updateSet} onToggle={setId => toggleSetDone(current, setId)} onFinish={() => void finish()} />;
          })()}
          {phase === 'active' && view === 'list' && (
            <>
              {liveExercises.map((ex, exIdx) => {
                const prev = historyMap[ex.exerciseId];
                const prevLabel = prev
                  ? prev.lastDurationSeconds
                    ? `${prev.lastDurationSeconds}s`
                    : `${prev.lastWeightKg ? prev.lastWeightKg + 'kg × ' : ''}${prev.lastReps ?? 0} lần`
                  : 'Chưa có';
                return (
                  <section
                    key={`${ex.exerciseId}-${exIdx}`}
                    className="overflow-hidden rounded-[4px] border border-border bg-card"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/30 px-4 py-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[#f97316]">
                            #{exIdx + 1}
                          </span>
                          <h3 className="truncate text-sm font-bold text-foreground">{ex.nameVi}</h3>
                        </div>
                        <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                          Nghỉ mục tiêu: {ex.restSeconds}s · Buổi trước: <strong>{prevLabel}</strong>
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        {poseLinks[ex.exerciseId] && (
                          <Link
                            href={'/app/tap-ai?exercise=' + encodeURIComponent(poseLinks[ex.exerciseId]) + '&handoff=' + encodeURIComponent(handoffKey)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex h-8 items-center gap-1 rounded-[4px] border border-primary/50 bg-primary/10 px-2.5 text-[11px] font-semibold text-primary-ink no-underline hover:bg-primary/20 dark:text-primary"
                          >
                            <Camera size={12} />
                            <span>Đếm bằng Phòng tập AI</span>
                          </Link>
                        )}
                        <Link
                          href={ex.slug ? `/bai-tap/${ex.slug}` : '/bai-tap?q=' + encodeURIComponent(ex.nameVi)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex h-8 items-center gap-1 rounded-[4px] border border-border bg-background px-2.5 text-[11px] font-medium text-muted-foreground no-underline hover:text-foreground"
                        >
                          <span>Hướng dẫn</span>
                          <ExternalLink size={11} />
                        </Link>
                      </div>
                    </div>

                    <div className="p-3 sm:p-4">
                      <div className="grid grid-cols-[24px_minmax(0,1fr)_minmax(0,1fr)_40px_28px] sm:grid-cols-[40px_1fr_92px_92px_48px_32px] items-center gap-2 pb-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        <span>Hiệp</span>
                        <span className="hidden sm:block">Buổi trước</span>
                        <span title="Để trống nếu tập không tạ">Tạ thêm (kg)</span>
                        <span>{ex.liveSets[0]?.isDuration ? 'Giây' : 'Số lần'}</span>
                        <span className="text-center">Xong</span>
                        <span className="sr-only">Xóa</span>
                      </div>

                      <div className="space-y-2">
                        {ex.liveSets.map((s, sIdx) => (
                          <div
                            key={s.id}
                            className={cn(
                              'grid grid-cols-[24px_minmax(0,1fr)_minmax(0,1fr)_40px_28px] sm:grid-cols-[40px_1fr_92px_92px_48px_32px] items-center gap-2 rounded-[4px] px-1 py-1.5 transition-colors',
                              s.done ? 'bg-emerald-500/10' : 'bg-background/60',
                            )}
                          >
                            <span className="text-center font-mono text-xs font-bold text-muted-foreground">
                              {sIdx + 1}
                            </span>

                            <span className="hidden truncate font-mono text-[11px] text-muted-foreground sm:block">
                              {prevLabel}
                            </span>

                            <input
                              type="number"
                              min={0}
                              max={1000}
                              step="0.5"
                              aria-label={`Mức tạ hiệp ${sIdx + 1}`}
                              placeholder="Không tạ"
                              value={Number.isFinite(s.weightKg) && s.weightKg !== 0 ? s.weightKg : ''}
                              onChange={e =>
                                // Empty means bodyweight (0 kg extra load).
                                updateSet(exIdx, s.id, { weightKg: e.target.value === '' ? 0 : e.target.valueAsNumber })
                              }
                              className="h-9 w-full rounded-[4px] border border-border bg-background px-2 font-mono text-xs text-foreground"
                            />

                            {s.isDuration ? (
                              <input
                                type="number"
                                min={1}
                                max={14400}
                                aria-label={`Số giây hiệp ${sIdx + 1}`}
                                value={Number.isFinite(s.durationSeconds) ? s.durationSeconds : ''}
                                onChange={e =>
                                  updateSet(exIdx, s.id, {
                                    durationSeconds: e.target.valueAsNumber,
                                  })
                                }
                                className="h-9 w-full rounded-[4px] border border-border bg-background px-2 font-mono text-xs text-foreground"
                              />
                            ) : (
                              <input
                                type="number"
                                min={1}
                                max={500}
                                aria-label={`Số lần hiệp ${sIdx + 1}`}
                                value={Number.isFinite(s.reps) ? s.reps : ''}
                                onChange={e =>
                                  updateSet(exIdx, s.id, { reps: e.target.valueAsNumber })
                                }
                                className="h-9 w-full rounded-[4px] border border-border bg-background px-2 font-mono text-xs text-foreground"
                              />
                            )}

                            <button
                              type="button"
                              onClick={() => toggleSetDone(exIdx, s.id)}
                              aria-label={`Hoàn thành hiệp ${sIdx + 1} — ${ex.nameVi}`}
                              aria-pressed={s.done}
                              className={cn(
                                'mx-auto flex h-9 w-10 cursor-pointer items-center justify-center rounded-[4px] border transition-colors',
                                s.done
                                  ? 'border-emerald-600 bg-emerald-500 text-white'
                                  : 'border-border bg-background text-muted-foreground hover:border-emerald-500 hover:text-emerald-600',
                              )}
                            >
                              <Check size={15} strokeWidth={3} />
                            </button>

                            <button
                              type="button"
                              onClick={() => removeSet(exIdx, s.id)}
                              disabled={ex.liveSets.length <= 1}
                              aria-label={`Xóa hiệp ${sIdx + 1}`}
                              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-30"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() => addSet(exIdx)}
                        className="mt-3 inline-flex cursor-pointer items-center gap-1 rounded-[4px] border border-dashed border-border px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:border-foreground hover:text-foreground"
                      >
                        <Plus size={13} />
                        <span>Thêm hiệp</span>
                      </button>
                    </div>
                  </section>
                );
              })}
            </>
          )}

          {cameraOpen && cameraSet && shown && (
            <div className="fixed inset-0 z-[60] overflow-y-auto bg-background" role="dialog" aria-label="Đếm bằng camera">
              <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-border bg-card px-4 py-3">
                <p className="text-sm font-bold text-foreground">{shown.nameVi} · Hiệp {shown.liveSets.indexOf(cameraSet) + 1}/{shown.liveSets.length} · {cameraSet.reps} lần</p>
                <button type="button" className="min-h-11 shrink-0 cursor-pointer rounded-lg border border-border px-4 text-sm font-semibold" onClick={() => setCamera(null)}>Xong, về buổi tập</button>
              </div>
              <PoseStudio key={cameraSet.id} ownerId={ownerId} initialExercise={poseLinks[shown.exerciseId] as never} exerciseFromLink
                catalogIds={{ [poseLinks[shown.exerciseId]]: shown.exerciseId }} target={cameraSet.reps} onResult={onCameraResult} />
            </div>
          )}

          {/* POST-WORKOUT SUMMARY */}
          {(phase === 'summary' || phase === 'saved') && (
            <section className="space-y-6 rounded-[4px] border border-border bg-card p-6">
              <div className="space-y-1 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/20 text-primary-ink dark:text-primary">
                  <Trophy size={24} />
                </div>
                <h2 className="text-2xl font-bold text-foreground">
                  {phase === 'saved' ? 'Đã lưu buổi tập thành công!' : 'Tổng kết buổi tập'}
                </h2>
                <p className="text-sm font-semibold text-foreground">{dayTitle}</p>
                <p className="text-sm text-muted-foreground">
                  {templateTitle !== dayTitle ? templateTitle + ' · ' : ''}{dayLabel}
                </p>
              </div>

              {/* 4 SUMMARY KPI CARDS */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-[4px] border border-border bg-background p-4 text-center">
                  <Clock size={16} className="mx-auto text-primary" />
                  <p className="mt-1 font-mono text-xl font-bold text-foreground">
                    {formatClock(elapsedSec)}
                  </p>
                  <p className="text-[11px] text-muted-foreground">Thời gian tập</p>
                </div>
                <div className="rounded-[4px] border border-border bg-background p-4 text-center">
                  <Award size={16} className="mx-auto text-emerald-500" />
                  <p className="mt-1 font-mono text-xl font-bold text-foreground">
                    {totals.totalVolumeKg > 0 ? Math.round(totals.totalVolumeKg) + ' kg' : '—'}
                  </p>
                  <p className="text-[11px] text-muted-foreground">{totals.totalVolumeKg > 0 ? 'Tổng khối lượng tạ' : 'Không dùng tạ'}</p>
                </div>
                <div className="rounded-[4px] border border-border bg-background p-4 text-center">
                  <Check size={16} className="mx-auto text-blue-500" />
                  <p className="mt-1 font-mono text-xl font-bold text-foreground">
                    {totals.doneSets}/{totals.totalSets} hiệp
                  </p>
                  <p className="text-[11px] text-muted-foreground">{totals.totalReps} lần{totals.totalDurationSeconds>0?' · '+totals.totalDurationSeconds+' giây thực hiện':''}</p>
                </div>
                <div className="rounded-[4px] border border-border bg-background p-4 text-center">
                  <Check size={16} className="mx-auto text-orange-500" />
                  <p className="mt-1 font-mono text-xl font-bold text-foreground">
                    {totals.doneExercises}/{liveExercises.length} bài
                  </p>
                  <p className="text-[11px] text-muted-foreground">Bài có hiệp hoàn thành</p>
                </div>
              </div>

              {/* PERSONAL RECORDS (PR) */}
              {totals.prList.length > 0 && (
                <div className="rounded-[4px] border border-primary/50 bg-primary/10 p-4">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-primary-ink dark:text-primary">
                    <Trophy size={15} />
                    <span>Chúc mừng! Bạn đạt {totals.prList.length} kỷ lục cá nhân mới (PR)</span>
                  </h3>
                  <ul className="mt-2 space-y-1 text-xs text-foreground">
                    {totals.prList.map(pr => (
                      <li key={pr.exerciseId}>
                        <strong>{pr.nameVi}:</strong> {pr.reason}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {phase === 'summary' ? (
                <div className="space-y-4">
                  {liveExercises.some(ex => images[ex.exerciseId]?.weighted && ex.liveSets.some(s => s.done)) && (
                    <fieldset disabled={saving || frozenLog.current !== null} className="space-y-2">
                      <legend className="text-sm font-semibold text-foreground">Bạn dùng tạ bao nhiêu kg? (không bắt buộc)</legend>
                      {liveExercises.map((ex, i) => images[ex.exerciseId]?.weighted && ex.liveSets.some(s => s.done) && (
                        <label key={ex.exerciseId + i} className="flex items-center justify-between gap-3 text-sm text-foreground">
                          <span>{ex.nameVi}</span>
                          <input type="number" inputMode="decimal" min={0} max={1000} step={0.5} value={ex.liveSets.find(s => s.done)!.weightKg || ''}
                            onChange={e => { const weightKg = e.target.valueAsNumber || 0; ex.liveSets.filter(s => s.done).forEach(s => updateSet(i, s.id, { weightKg })); }}
                            className="h-11 w-24 rounded-lg border border-border bg-background text-center" />
                        </label>
                      ))}
                    </fieldset>
                  )}
                  {frozenLog.current === null && (
                    <button type="button" className="cursor-pointer text-sm font-semibold underline" onClick={() => { setView('list'); setPhase('active'); }}>Sửa số lần đã tập</button>
                  )}

                  <fieldset disabled={saving || frozenLog.current !== null} className="space-y-2">
                    <legend className="text-sm font-semibold text-foreground">Buổi này nặng cỡ nào? (không bắt buộc)</legend>
                    <div className="grid grid-cols-4 gap-2 pt-2">
                      {([['Nhẹ', 4], ['Vừa sức', 6], ['Nặng', 8], ['Hết sức', 10]] as const).map(([label, value]) => (
                        <button key={value} type="button" aria-pressed={rpe === value} onClick={() => setRpe(rpe === value ? 0 : value)}
                          className={cn('min-h-11 cursor-pointer rounded-lg border text-xs font-semibold', rpe === value ? 'border-primary bg-primary/20 text-foreground' : 'border-border text-muted-foreground')}>{label}</button>
                      ))}
                    </div>
                    <textarea value={notes} onChange={e => setNotes(e.target.value)} maxLength={1000} rows={2} aria-label="Ghi chú buổi tập" placeholder="Ghi chú (không bắt buộc)"
                      className="w-full rounded-lg border border-border bg-background p-3 text-sm text-foreground" />
                  </fieldset>

                  {saveError && (
                    <p role="alert" className="rounded-[4px] border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                      {saveError}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                    <button
                      type="button"
                      disabled={saving || frozenLog.current !== null}
                      onClick={() => setPhase('active')}
                      className="h-10 cursor-pointer rounded-[4px] border border-border px-4 text-xs font-semibold text-foreground hover:bg-muted"
                    >
                      ← Quay lại tập tiếp
                    </button>
                    <button
                      type="button"
                      disabled={saving || starting || totals.doneSets === 0}
                      onClick={() => void handleSaveWorkout()}
                      className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-[4px] bg-primary px-6 text-xs font-bold text-primary-foreground hover:bg-primary/85 disabled:opacity-60"
                    >
                      {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                      <span>{saving ? 'Đang lưu...' : saveError ? 'Thử lưu lại' : 'Lưu kết quả'}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  {savedLogId && (
                    <Link
                      href={`/ket-qua-tap/${encodeURIComponent(savedLogId)}`}
                      className="inline-flex h-10 items-center gap-1.5 rounded-[4px] bg-primary px-5 text-xs font-bold text-primary-foreground no-underline hover:bg-primary/85"
                    >
                      <span>Xem chi tiết kết quả</span>
                    </Link>
                  )}
                  <Link
                    href="/app/tien-do"
                    className="inline-flex h-10 items-center gap-1.5 rounded-[4px] border border-border bg-background px-4 text-xs font-semibold text-foreground no-underline hover:bg-muted"
                  >
                    <span>Xem biểu đồ Tiến độ</span>
                  </Link>
                  <button
                    type="button"
                    onClick={onClose}
                    className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-[4px] border border-border px-4 text-xs font-semibold text-muted-foreground hover:text-foreground"
                  >
                    <span>Quay lại Kế hoạch</span>
                  </button>
                </div>
              )}
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
