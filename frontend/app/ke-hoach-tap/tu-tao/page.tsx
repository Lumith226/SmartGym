import type { Metadata } from 'next';
import { publicMetadata } from '../../catalog-public';
import { ProgramWorkspace } from '../../../components/planner/program-workspace';
import { AuthUnavailable, requireProfile } from '../../auth/session';
import { EXERCISE_ID, first, loadPlannerData } from '../data';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  return publicMetadata('/ke-hoach-tap/tu-tao', 'Tự tạo kế hoạch tập — SmartGym', 'Tự thiết kế lịch tập 7 ngày bằng bài tập trong thư viện SmartGym.');
}

/** A new plan: built here, saved to the Workout service with "Lưu kế hoạch". */
export default async function NewProgramPage({ searchParams }: { searchParams: Promise<{ add?: string | string[] }> }) {
  const add = first((await searchParams).add);
  const profile = await requireProfile('/ke-hoach-tap/tu-tao');
  if (!profile) return <AuthUnavailable retry="/ke-hoach-tap/tu-tao" />;
  const data = await loadPlannerData();
  return (
    <ProgramWorkspace mode={{ kind: 'new', addExerciseId: add && EXERCISE_ID.test(add) ? add : undefined }} templates={data.templates}
      catalogExercises={data.exercises} poseLinks={data.poseLinks} muscleLabels={data.muscleLabels} ownerId={profile.id} userTimeZone={profile.timeZone || 'Asia/Ho_Chi_Minh'} />
  );
}
