import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { catalog, type ExerciseCard } from '../../catalog';
import { publicMetadata } from '../../catalog-public';
import { readExercisePoseLinks } from '../../exercise-pose';
import {
  WorkoutPlanner,
  type ProgramCategoryDto,
  type ProgramTemplateDto,
} from '../../../components/workout-planner';
import { AuthUnavailable, requireProfile } from '../../auth/session';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  return publicMetadata(
    `/ke-hoach-tap/${id}`,
    id === 'tu-tao' ? 'Tự tạo kế hoạch tập — SmartGym' : 'Chi tiết chương trình tập — SmartGym',
    'Xem lịch tập 7 ngày, tùy chỉnh bài tập và bắt đầu buổi tập ngay trên SmartGym.',
  );
}

export default async function ProgramDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ add?: string | string[] }>;
}) {
  const { id } = await params;
  const profile = await requireProfile(`/ke-hoach-tap/${id}`);
  if (!profile) return <AuthUnavailable retry={`/ke-hoach-tap/${id}`} />;

  const query = await searchParams;
  const rawAdd = Array.isArray(query.add) ? query.add[0] : query.add;
  const initialAddExerciseId =
    typeof rawAdd === 'string' && /^[a-z][a-z0-9_]{0,79}$/.test(rawAdd)
      ? rawAdd
      : undefined;

  const [templatesRes, categoriesRes, exercisesRes, poseRes] = await Promise.allSettled([
    catalog('/api/v1/program-templates'),
    catalog('/api/v1/program-categories'),
    catalog('/api/v1/exercises?limit=100&sort=name'),
    readExercisePoseLinks(),
  ]);

  const templates: ProgramTemplateDto[] =
    templatesRes.status === 'fulfilled' && Array.isArray(templatesRes.value?.items)
      ? templatesRes.value.items
      : [];
  const categories: ProgramCategoryDto[] =
    categoriesRes.status === 'fulfilled' && Array.isArray(categoriesRes.value?.items)
      ? categoriesRes.value.items
      : [];
  const exercises: ExerciseCard[] =
    exercisesRes.status === 'fulfilled' && Array.isArray(exercisesRes.value?.items)
      ? exercisesRes.value.items
      : [];
  const poseLinks: Record<string, string> =
    poseRes.status === 'fulfilled' && poseRes.value ? poseRes.value : {};

  const isCustom = id === 'tu-tao';
  if (!isCustom && !templates.some(t => t.id === id)) {
    notFound();
  }

  return (
    <WorkoutPlanner
      initialTemplates={templates}
      initialCategories={categories}
      initialTemplateId={isCustom ? '__custom_plan__' : id}
      initialAddExerciseId={initialAddExerciseId}
      catalogExercises={exercises}
      poseLinks={poseLinks}
      userTimeZone={profile.timeZone || 'Asia/Ho_Chi_Minh'}
    />
  );
}
