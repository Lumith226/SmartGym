import { catalog, type ExerciseCard } from '../catalog';
import { readExercisePoseLinks } from '../exercise-pose';
import type { ProgramCategoryDto, ProgramTemplateDto } from '../../components/planner/schedule-utils';

const items = <T,>(result: PromiseSettledResult<{ items?: unknown } | undefined>): T[] =>
  result.status === 'fulfilled' && Array.isArray(result.value?.items) ? (result.value.items as T[]) : [];

/** Catalog data every plans page needs: templates, categories, exercises, muscles and pose links. */
export async function loadPlannerData() {
  const [templates, categories, exercises, muscles, pose] = await Promise.allSettled([
    catalog('/api/v1/program-templates'),
    catalog('/api/v1/program-categories'),
    catalog('/api/v1/exercises?limit=100&sort=name'),
    catalog('/api/v1/muscle-groups'),
    readExercisePoseLinks(),
  ]);
  return {
    templates: items<ProgramTemplateDto>(templates),
    categories: items<ProgramCategoryDto>(categories),
    exercises: items<ExerciseCard>(exercises),
    muscleLabels: Object.fromEntries(items<{ id: string; labelVi: string }>(muscles).map(m => [m.id, m.labelVi])) as Record<string, string>,
    poseLinks: (pose.status === 'fulfilled' && pose.value ? pose.value : {}) as Record<string, string>,
  };
}

export const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
export const EXERCISE_ID = /^[a-z][a-z0-9_]{0,79}$/;
export const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
