import { MyProgramsView } from '../../../components/planner/my-programs-view';
import { AuthUnavailable, requireProfile } from '../../auth/session';
import { catalog, type ExerciseCard } from '../../catalog';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Kế hoạch của tôi — SmartGym' };

export default async function MyProgramsPage({ searchParams }: { searchParams: Promise<{ status?: string | string[] }> }) {
  const archived = (await searchParams).status === 'ARCHIVED';
  const path = '/ke-hoach-tap/cua-toi' + (archived ? '?status=ARCHIVED' : '');
  if (!(await requireProfile(path))) return <AuthUnavailable retry={path} />;
  const exercises = await catalog('/api/v1/exercises?limit=100&sort=name').catch(() => undefined);
  return <MyProgramsView status={archived ? 'ARCHIVED' : 'ACTIVE'} catalogExercises={Array.isArray(exercises?.items) ? exercises.items as ExerciseCard[] : []} />;
}
