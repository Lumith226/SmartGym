import { catalog, type CatalogParams } from '../../catalog';
import { PoseStudio } from '../../../components/pose-studio';
import { DEFAULT_V4_EXERCISES, type V4ExerciseConfig } from '../../../components/pose-studio-contracts';
import { poseCapabilities } from '../../exercise-pose';
import { AuthUnavailable, requireProfile } from '../../auth/session';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Phòng tập AI — SmartGym' };

export default async function TrainingPage({ searchParams }: { searchParams: Promise<CatalogParams> }) {
  const params = await searchParams;
  const exerciseParam = typeof params.exercise === 'string' ? params.exercise : undefined;
  const destination = exerciseParam ? `/app/tap-ai?${new URLSearchParams({ exercise: exerciseParam })}` : '/app/tap-ai';
  const profile = await requireProfile(destination);
  if (!profile) return <AuthUnavailable retry={destination} />;

  const [supported, linksRes, catalogRes] = await Promise.all([
    poseCapabilities().catch(() => []),
    catalog('/api/v1/pose-exercise-links').catch(() => ({ items: [] })),
    catalog('/api/v1/exercises?limit=100').catch(() => ({ items: [] })),
  ]);

  const enabledMap = new Map<string, boolean>();
  for (const link of linksRes?.items ?? []) {
    if (link.poseId) {
      enabledMap.set(link.poseId, link.enabled !== false);
    }
  }

  // Each pose exercise is named as its linked library exercise, so the studio and the library agree.
  const linkedExercise = (poseId: string): { nameVi?: string; slug?: string } | undefined => {
    const link = (linksRes?.items ?? []).find((value: any) => value.poseId === poseId);
    return link?.exerciseId && link.published !== false ? link : undefined;
  };
  const baseExercises = (supported.length ? supported.map(item => {
    const builtin = DEFAULT_V4_EXERCISES.find(value => value.id === item.id);
    return {
      id: item.id,
      name: builtin?.name ?? item.name,
      version: item.version || builtin?.version || '',
      label_count: item.label_count || builtin?.label_count || 0,
      labels: (item.labels?.length ? item.labels : builtin?.labels ?? []) as V4ExerciseConfig['labels'],
      subtitle: builtin?.subtitle ?? item.subtitle,
      catalogSlug: builtin?.catalogSlug ?? '',
    };
  }) : DEFAULT_V4_EXERCISES).map(ex => {
    const linked = linkedExercise(ex.id);
    return linked?.nameVi ? { ...ex, name: linked.nameVi, catalogSlug: linked.slug || ex.catalogSlug } : ex;
  });

  const exercises: V4ExerciseConfig[] = baseExercises.map(ex => ({
    ...ex,
    enabled: enabledMap.has(ex.id) ? enabledMap.get(ex.id)! : true,
  }));

  const libraryExercises = (catalogRes?.items ?? []).map((item: any) => ({
    id: item.id as string,
    name: (item.nameVi || item.name || item.id) as string,
    slug: (item.slug || '') as string,
  }));

  const exerciseFromLink = exercises.find(item => item.id === exerciseParam);
  const firstEnabled = exercises.find(item => item.enabled !== false);
  const exercise = exerciseFromLink ?? firstEnabled ?? exercises[0];

  return (
    <>
    <h1 className="sr-only">Phòng tập AI</h1>
    <PoseStudio
      ownerId={profile.id}
      isAdmin={profile.roles.includes('ADMIN')}
      key={profile.id+':'+exercise.id}
      initialExercise={exercise.id}
      initialExercises={exercises}
      disabledExerciseIds={[...enabledMap].filter(([, enabled]) => !enabled).map(([id]) => id)}
      exerciseFromLink={Boolean(exerciseFromLink)}
      libraryExercises={libraryExercises}
      catalogNames={Object.fromEntries((linksRes?.items ?? []).filter((link: any) => link.poseId && link.nameVi).map((link: any) => [link.poseId as string, link.nameVi as string]))}
      catalogIds={Object.fromEntries((linksRes?.items ?? []).filter((link: any) => link.poseId && link.exerciseId).map((link: any) => [link.poseId as string, link.exerciseId as string]))}
    />
    </>
  );
}
