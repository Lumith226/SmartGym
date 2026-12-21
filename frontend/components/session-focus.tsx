'use client';

import * as React from 'react';
import Link from 'next/link';
import { Camera, ChevronLeft, ChevronRight, Dumbbell, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { cn } from '../lib/utils';

export type FocusSet = { id: string; weightKg: number; reps: number; durationSeconds: number; isDuration: boolean; done: boolean; skipped?: boolean; timeSeconds?: number };
const pending = (s: FocusSet) => !s.done && !s.skipped;
export type FocusExercise = { exerciseId: string; slug: string; nameVi: string; liveSets: FocusSet[] };

type Detail = { instructions?: string[]; commonMistakes?: string[]; media?: { kind: string; url: string; role?: string }[] };

const REP_MS = 3000;
const READY_MS = 5000;
const clock = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
const BIG = 'inline-flex min-h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-primary px-6 text-base font-bold text-primary-foreground no-underline hover:bg-primary/85';
const SOFT = 'inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-border bg-card px-4 text-sm font-semibold text-foreground no-underline hover:bg-muted disabled:opacity-40';

/** A short beep for each count, plus the number read aloud where a Vietnamese voice exists. */
function useCue(muted: boolean) {
  const ctx = React.useRef<AudioContext | null>(null);
  const unlock = () => { try { ctx.current ??= new AudioContext(); void ctx.current.resume(); } catch { /* no sound */ } };
  const cue = React.useCallback((say: string, high = false) => {
    if (muted) return;
    const audio = ctx.current;
    if (audio) {
      const tone = audio.createOscillator();
      tone.frequency.value = high ? 880 : 520;
      tone.connect(audio.destination);
      tone.start();
      tone.stop(audio.currentTime + (high ? 0.3 : 0.08));
    }
    const voice = window.speechSynthesis?.getVoices().find(v => v.lang.toLowerCase().startsWith('vi'));
    if (!voice) return;
    const words = new SpeechSynthesisUtterance(say);
    words.voice = voice;
    words.lang = voice.lang;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(words);
  }, [muted]);
  return { cue, unlock };
}

/**
 * Guided player: get ready → set counts down on its own → rest → next set or exercise.
 * The session owns the records and the rest clock; this drives the flow.
 */
export function SessionFocus({ held, onCamera, storageKey, exercises, current, onCurrent, previous, frames, paused, onPause, restLeft, onRest, onSkipRest, onPatch, onToggle, onFinish }: {
  /** True while the camera is counting: the tempo counter stands still. */
  held: boolean;
  onCamera?: () => void;
  storageKey: string;
  exercises: FocusExercise[];
  current: number;
  onCurrent: (index: number) => void;
  previous: string;
  frames: string[];
  paused: boolean;
  onPause: (paused: boolean) => void;
  restLeft: number;
  onRest: (delta: number) => void;
  onSkipRest: () => void;
  onPatch: (exercise: number, setId: string, patch: Partial<FocusSet>) => void;
  onToggle: (setId: string) => void;
  onFinish: () => void;
}) {
  const ex = exercises[current];
  const index = ex.liveSets.findIndex(pending);
  const set = ex.liveSets[index];
  const nextIndex = [...exercises.keys()].map(i => (current + 1 + i) % exercises.length).find(i => i !== current && exercises[i].liveSets.some(pending));
  const allDone = !exercises.some(e => e.liveSets.some(pending));

  const [started, setStarted] = React.useState(false);
  const [muted, setMuted] = React.useState(false);
  const { cue, unlock } = useCue(muted);
  const running = started && !paused && !held;

  // The set being performed: which one, whether still getting ready, and the time left in that stage.
  const [step, setStep] = React.useState<{ id: string; ready: boolean; left: number; resume?: number } | null>(null);
  const [interrupted] = React.useState<{ id: string; left: number } | null>(() => {
    try { return JSON.parse(localStorage.getItem(storageKey) ?? 'null'); } catch { return null; }
  });
  React.useEffect(() => {
    if (!step || step.ready || step.left <= 0) return;
    try { localStorage.setItem(storageKey, JSON.stringify({ id: step.id, left: step.left })); } catch { /* storage unavailable */ }
  }, [step, storageKey]);
  const [last, setLast] = React.useState<{ exercise: number; setId: string } | null>(null);
  const resting = restLeft > 0;
  const total = set ? (set.isDuration ? (set.durationSeconds || 30) * 1000 : (set.reps || 10) * REP_MS) : 0;

  React.useEffect(() => {
    if (!started || resting || !set) { if (step) setStep(null); return; }
    if (step?.id !== set.id) setStep({ id: set.id, ready: true, left: READY_MS, resume: interrupted?.id === set.id ? interrupted.left : undefined });
  }, [started, resting, set, step]);

  React.useEffect(() => {
    if (!running || resting || !step) return;
    let then = Date.now();
    const timer = setInterval(() => {
      const now = Date.now(), passed = Math.min(now - then, 1500);
      then = now;
      setStep(s => (s ? { ...s, left: s.left - passed } : s));
    }, 200);
    return () => clearInterval(timer);
  }, [running, resting, step?.id]);

  // What is shown: seconds while getting ready or holding, repetitions otherwise.
  const count = !step ? 0 : step.ready || set?.isDuration ? Math.ceil(step.left / 1000) : Math.ceil(step.left / REP_MS);

  React.useEffect(() => {
    if (!running || !step || !set || step.id !== set.id) return;
    if (step.left <= 0) {
      if (step.ready) { cue('Bắt đầu', true); setStep({ id: set.id, ready: false, left: Math.min(step.resume ?? total, total) }); }
      else { cue('Nghỉ', true); finishSet(); }
      return;
    }
    // Reps are all counted; holds only call out the last five seconds.
    if (step.ready ? count <= 3 : !set.isDuration || count <= 5) cue(String(count));
  }, [count, step?.ready, step?.left !== undefined && step.left <= 0, running]);

  function finishSet() {
    if (!set) return;
    // How long the set actually ran, kept with the record.
    const spent = step && !step.ready ? Math.round((total - Math.max(0, step.left)) / 1000) : 0;
    if (!set.isDuration && spent >= 1) onPatch(current, set.id, { timeSeconds: spent });
    setLast({ exercise: current, setId: set.id });
    setStep(null);
    onToggle(set.id);
  }

  // Stopping early records what was really counted; stopping before the first one skips the set.
  function stopSet() {
    if (!set || !step) return;
    const spent = total - Math.max(0, step.left);
    const done = Math.floor(spent / (set.isDuration ? 1000 : REP_MS));
    if (done < 1) { skipSet(); return; }
    onPatch(current, set.id, set.isDuration ? { durationSeconds: done } : { reps: done });
    finishSet();
  }
  function skipSet() {
    if (!set) return;
    setStep(null);
    onPatch(current, set.id, { skipped: true });
  }
  function skipExercise() {
    setStep(null);
    onSkipRest();
    ex.liveSets.filter(pending).forEach(s => onPatch(current, s.id, { skipped: true }));
  }

  // Move on by itself once this exercise runs out, so the rest screen already shows what comes next.
  // Only then: browsing back to a finished exercise with the arrows must stay there.
  const working = React.useRef(-1);
  React.useEffect(() => {
    if (set) { working.current = current; return; }
    if (!started || working.current !== current) return;
    working.current = -1;
    if (nextIndex !== undefined) onCurrent(nextIndex);
    else if (allDone) onFinish();
  }, [started, set, current, nextIndex, allDone]);

  // Lists carry one picture per exercise; the detail has both poses, the video and the steps.
  const [guideOpen, setGuideOpen] = React.useState(false);
  const [details, setDetails] = React.useState<Record<string, Detail | 'error'>>({});
  const detail = details[ex.slug];
  const guide = detail && detail !== 'error' ? detail : undefined;
  React.useEffect(() => {
    if (!ex.slug || guide) return;
    fetch('/api/v1/exercises/' + encodeURIComponent(ex.slug), { credentials: 'same-origin' })
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then(data => setDetails(d => ({ ...d, [ex.slug]: data })), () => setDetails(d => ({ ...d, [ex.slug]: 'error' })));
  }, [ex.slug, guideOpen]);

  const images = (guide?.media ?? []).filter(m => m.kind === 'IMAGE').sort((a, b) => Number(a.role === 'peak') - Number(b.role === 'peak')).map(m => m.url);
  const pictures = images.length ? images : frames;

  // Alternate the start and peak pictures only while a set is being performed, in step with the rep pace.
  const moving = running && !resting && step !== null && !step.ready;
  const [tick, setTick] = React.useState(0);
  React.useEffect(() => {
    if (!moving || pictures.length < 2) { setTick(0); return; }
    const timer = setInterval(() => setTick(t => t + 1), REP_MS / 2);
    return () => clearInterval(timer);
  }, [moving, pictures.length]);

  const lastSet = last ? exercises[last.exercise]?.liveSets.find(s => s.id === last.setId) : undefined;

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4 text-center">
      <div className="flex items-center gap-2">
        <button type="button" className={SOFT} disabled={current === 0} onClick={() => onCurrent(current - 1)} aria-label="Bài trước"><ChevronLeft size={18} /></button>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-muted-foreground">Bài {current + 1}/{exercises.length}</p>
          <div className="mt-1 flex gap-1" aria-hidden="true">
            {exercises.map((e, i) => <span key={i} className={cn('h-1.5 flex-1 rounded-full', e.liveSets.every(s => s.done) ? 'bg-emerald-500' : i === current ? 'bg-primary' : 'bg-border')} />)}
          </div>
        </div>
        <button type="button" className={SOFT} disabled={current === exercises.length - 1} onClick={() => onCurrent(current + 1)} aria-label="Bài tiếp"><ChevronRight size={18} /></button>
        <button type="button" className={SOFT} onClick={() => setMuted(!muted)} aria-label={muted ? 'Bật tiếng' : 'Tắt tiếng'}>{muted ? <VolumeX size={18} /> : <Volume2 size={18} />}</button>
      </div>

      <div className="relative mx-auto grid aspect-square w-full max-w-xs place-items-center overflow-hidden rounded-xl border border-border bg-white">
        {pictures.length ? pictures.map((url, i) => (
          <img key={url} src={url} alt={i === 0 ? ex.nameVi : ''} className={cn('absolute inset-0 h-full w-full object-contain p-2 transition-opacity duration-500', i === tick % pictures.length ? 'opacity-100' : 'opacity-0')} />
        )) : <Dumbbell size={56} className="text-muted-foreground" aria-hidden="true" />}
      </div>
      <div>
        <h3 className="text-2xl font-bold text-foreground">{ex.nameVi}</h3>
        <p className="text-sm text-muted-foreground">
          {set ? `Hiệp ${index + 1}/${ex.liveSets.length} · ${set.isDuration ? `${set.durationSeconds} giây` : `${set.reps} lần`}` : ex.liveSets.some(s => s.skipped) ? 'Đã bỏ qua phần còn lại' : 'Đã xong bài này'} · Buổi trước: {previous}
        </p>
      </div>

      <div>
        <button type="button" className={SOFT} aria-expanded={guideOpen} onClick={() => setGuideOpen(!guideOpen)}>{guideOpen ? 'Ẩn hướng dẫn' : 'Hướng dẫn nhanh'}</button>
        {guideOpen && (
          <div className="mt-2 max-h-56 space-y-2 overflow-y-auto rounded-xl border border-border bg-card p-4 text-left text-sm text-foreground">
            {!ex.slug || detail === 'error' ? <p>Chưa tải được hướng dẫn.</p> : !guide ? <p>Đang tải…</p> : (
              <>
                <ol className="list-decimal space-y-1 pl-5">{(guide.instructions ?? []).map(line => <li key={line}>{line}</li>)}</ol>
                {!!guide.commonMistakes?.length && <><p className="font-semibold">Lỗi hay gặp</p><ul className="list-disc space-y-1 pl-5">{guide.commonMistakes.map(line => <li key={line}>{line}</li>)}</ul></>}
              </>
            )}
          </div>
        )}
      </div>

      {resting ? (
        <div className="space-y-3 rounded-xl border border-primary bg-primary/10 p-5">
          <p className="text-sm font-semibold text-foreground">Nghỉ</p>
          <p className="text-6xl font-black tabular-nums text-foreground" role="timer">{clock(restLeft)}</p>
          <div className="flex justify-center gap-2">
            <button type="button" className={SOFT} onClick={() => onRest(-15)}>−15s</button>
            <button type="button" className={SOFT} onClick={() => onRest(15)}>+15s</button>
            <button type="button" className={SOFT} onClick={onSkipRest}>Tập luôn</button>
          </div>
          {last && lastSet?.done && !lastSet.isDuration && (
            <div className="flex items-center justify-center gap-3 text-sm text-foreground">
              <span>Hiệp vừa rồi làm được</span>
              <button type="button" className={SOFT} aria-label="Bớt một lần" onClick={() => onPatch(last.exercise, last.setId, { reps: Math.max(1, lastSet.reps - 1) })}>−</button>
              <strong className="w-8 text-lg tabular-nums">{lastSet.reps}</strong>
              <button type="button" className={SOFT} aria-label="Thêm một lần" onClick={() => onPatch(last.exercise, last.setId, { reps: Math.min(500, lastSet.reps + 1) })}>+</button>
            </div>
          )}
        </div>
      ) : started && step ? (
        <div className="space-y-1" role="timer">
          <p className="text-sm font-semibold text-muted-foreground">{step.ready ? 'Chuẩn bị' : set?.isDuration ? 'Giữ thêm (giây)' : 'Còn lại (lần)'}</p>
          <p className={cn('text-8xl font-black tabular-nums', step.ready ? 'text-[#b58900] dark:text-primary-ink' : 'text-foreground')}>{Math.max(0, count)}</p>
        </div>
      ) : null}

      {!started ? (
        set ? <button type="button" className={BIG} onClick={() => { unlock(); setStarted(true); onPause(false); }}><Play size={20} className="fill-current" />{exercises.some(e => e.liveSets.some(s => s.done || s.id === interrupted?.id)) ? 'Tập tiếp' : 'Bắt đầu tập'}</button>
          : <button type="button" className={BIG} onClick={() => (nextIndex !== undefined ? onCurrent(nextIndex) : onFinish())}>{nextIndex !== undefined ? 'Bài tiếp theo' : 'Hoàn thành buổi tập'}</button>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className={paused ? BIG : SOFT} onClick={() => { unlock(); onPause(!paused); }}>{paused ? <><Play size={18} />Tiếp tục</> : <><Pause size={18} />Tạm dừng</>}</button>
          {!resting && step && !step.ready ? <button type="button" className={BIG} onClick={stopSet}>Dừng hiệp</button>
            : <button type="button" className={SOFT} disabled={!set} onClick={skipExercise}>Bỏ qua bài này</button>}
        </div>
      )}

      {started && set && !resting && (
        <div className="flex justify-center gap-4 text-sm font-semibold text-muted-foreground">
          <button type="button" className="min-h-11 cursor-pointer underline" onClick={skipSet}>Bỏ hiệp này</button>
          {step && !step.ready && <button type="button" className="min-h-11 cursor-pointer underline" onClick={skipExercise}>Bỏ qua bài này</button>}
        </div>
      )}
      {!set && ex.liveSets.some(s => s.skipped) && (
        <button type="button" className={SOFT} onClick={() => ex.liveSets.filter(s => s.skipped).forEach(s => onPatch(current, s.id, { skipped: false }))}>Tập lại hiệp đã bỏ</button>
      )}

      {onCamera && set && !set.isDuration && <button type="button" className={SOFT} onClick={() => { unlock(); setStarted(true); onPause(false); onCamera(); }}><Camera size={16} />Đếm bằng camera</button>}
      {nextIndex !== undefined && <p className="text-xs text-muted-foreground">Tiếp theo: {exercises[nextIndex].nameVi}</p>}
    </div>
  );
}
