import { notFound } from 'next/navigation';
import { ProgramWorkspace } from '../../../../components/planner/program-workspace';
import { AuthUnavailable, requireProfile } from '../../../auth/session';
import { EXERCISE_ID, first, loadPlannerData, UUID } from '../../data';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Kế hoạch của tôi — SmartGym' };

/** One of the user's programs: edit, apply to the calendar, start a session, archive. */
export default async function ProgramPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ moi?: string | string[]; add?: string | string[] }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const path = `/ke-hoach-tap/cua-toi/${id}`;
  const profile = await requireProfile(path);
  if (!profile) return <AuthUnavailable retry={path} />;
  const data = await loadPlannerData();
  const query = await searchParams, add = first(query.add);
  return (
    <ProgramWorkspace mode={{ kind: 'program', programId: id, created: first(query.moi) === '1', addExerciseId: add && EXERCISE_ID.test(add) ? add : undefined }} templates={data.templates}
      catalogExercises={data.exercises} poseLinks={data.poseLinks} muscleLabels={data.muscleLabels} ownerId={profile.id} userTimeZone={profile.timeZone || 'Asia/Ho_Chi_Minh'} />
  );
}
