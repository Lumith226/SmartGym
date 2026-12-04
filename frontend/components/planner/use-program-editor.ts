'use client';

import * as React from 'react';
import type { ExerciseCard } from '../../app/catalog';
import { newExercise, type PlannerDay, type PlannerExercise } from './schedule-utils';

export type ExerciseDefaults = { sets: number; mode: 'reps' | 'seconds'; target: number; rest: number };
export type EditorState = { name: string; durationWeeks: number; days: PlannerDay[] };

/** Exercises, titles and order only: row ids do not make a change. */
const fingerprint = (s: EditorState) => JSON.stringify([s.name.trim(), s.durationWeeks, s.days.map(d =>
  [d.exercises.length ? d.title.trim() : '', d.exercises.map(e => [e.exerciseId, e.sets, e.targetReps, e.targetDurationSeconds, e.restSeconds])])]);

/**
 * Editing state of one weekly program: name, length and seven days. `dirty` compares with the
 * last saved state; `reset(state)` sets both after a load or a save.
 */
export function useProgramEditor(initial: EditorState) {
  const [state, setState] = React.useState(initial);
  const [saved, setSaved] = React.useState(() => fingerprint(initial));
  const dirty = fingerprint(state) !== saved;

  const reset = React.useCallback((next: EditorState) => { setState(next); setSaved(fingerprint(next)); }, []);
  /** Replaces the content but keeps it unsaved (e.g. a draft imported from this browser). */
  const load = React.useCallback((next: EditorState) => setState(next), []);

  const updateDay = React.useCallback((dayIndex: number, change: (day: PlannerDay) => PlannerDay) => {
    setState(s => ({ ...s, days: s.days.map(d => (d.dayIndex === dayIndex ? change(d) : d)) }));
  }, []);

  /** Adds the exercise to the day, or takes it out when it is already there. Returns true when added. */
  const toggleExercise = (dayIndex: number, card: ExerciseCard, defaults: ExerciseDefaults) => {
    const added = !state.days[dayIndex]?.exercises.some(x => x.exerciseId === card.id);
    updateDay(dayIndex, d => added
      ? { ...d, title: d.exercises.length ? d.title : `Buổi ${d.fullLabel}`, exercises: [...d.exercises, newExercise(card, defaults)].slice(0, 40) }
      : { ...d, exercises: d.exercises.filter(x => x.exerciseId !== card.id) });
    return added;
  };

  const removeExercise = React.useCallback((dayIndex: number, rowId: string) =>
    updateDay(dayIndex, d => ({ ...d, exercises: d.exercises.filter(x => x.id !== rowId) })), [updateDay]);

  const patchExercise = React.useCallback((dayIndex: number, rowId: string, patch: Partial<PlannerExercise>) =>
    updateDay(dayIndex, d => ({ ...d, exercises: d.exercises.map(x => (x.id === rowId ? { ...x, ...patch } : x)) })), [updateDay]);

  const swapExercise = React.useCallback((dayIndex: number, rowId: string, card: ExerciseCard) =>
    patchExercise(dayIndex, rowId, { exerciseId: card.id, slug: card.slug, nameVi: card.nameVi }), [patchExercise]);

  const moveExercise = React.useCallback((dayIndex: number, rowId: string, step: -1 | 1) =>
    updateDay(dayIndex, d => {
      const from = d.exercises.findIndex(x => x.id === rowId), to = from + step;
      if (from < 0 || to < 0 || to >= d.exercises.length) return d;
      const list = [...d.exercises];
      [list[from], list[to]] = [list[to], list[from]];
      return { ...d, exercises: list };
    }), [updateDay]);

  /** Swaps the content of two weekdays; the weekday labels stay in place. */
  const moveDay = React.useCallback((from: number, to: number) => {
    if (from === to) return;
    setState(s => {
      const a = s.days[from], b = s.days[to];
      return { ...s, days: s.days.map(d => d.dayIndex === from ? { ...d, title: b.title, exercises: b.exercises }
        : d.dayIndex === to ? { ...d, title: a.title, exercises: a.exercises } : d) };
    });
  }, []);

  const setMeta = React.useCallback((patch: Partial<Pick<EditorState, 'name' | 'durationWeeks'>>) => setState(s => ({ ...s, ...patch })), []);

  return { state, dirty, reset, load, setMeta, updateDay, toggleExercise, removeExercise, patchExercise, swapExercise, moveExercise, moveDay };
}

export type ProgramEditor = ReturnType<typeof useProgramEditor>;
