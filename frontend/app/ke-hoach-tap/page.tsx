import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { publicMetadata } from '../catalog-public';
import { LibraryView } from '../../components/planner/library-view';
import { AuthUnavailable, requireProfile } from '../auth/session';
import { EXERCISE_ID, first, loadPlannerData } from './data';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  return publicMetadata(
    '/ke-hoach-tap',
    'Kế hoạch tập luyện — SmartGym',
    'Chọn lộ trình tập luyện từ thư viện SmartGym hoặc tự tạo kế hoạch 7 ngày, lưu lại, xếp vào lịch và xem kết quả tập.',
  );
}

export default async function WorkoutPlansLandingPage({ searchParams }: {
  searchParams: Promise<{ template?: string | string[]; add?: string | string[] }>;
}) {
  const params = await searchParams;
  // Old links: ?template=<id> opens the template, ?add=<exerciseId> starts a plan with that exercise.
  const template = first(params.template), add = first(params.add);
  if (add && EXERCISE_ID.test(add)) redirect(`/ke-hoach-tap/tu-tao?add=${encodeURIComponent(add)}`);
  if (template && /^[a-z][a-z0-9_-]{1,63}$/.test(template)) redirect(`/ke-hoach-tap/${encodeURIComponent(template)}`);
  const profile = await requireProfile('/ke-hoach-tap');
  if (!profile) return <AuthUnavailable retry="/ke-hoach-tap" />;
  const data = await loadPlannerData();
  return <LibraryView templates={data.templates} categories={data.categories} catalogExercises={data.exercises} muscleLabels={data.muscleLabels} />;
}
