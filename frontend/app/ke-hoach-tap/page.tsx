import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { catalog, type ExerciseCard } from '../catalog';
import { publicMetadata } from '../catalog-public';
import { readExercisePoseLinks } from '../exercise-pose';
import {
  WorkoutPlanner,
  type ProgramCategoryDto,
  type ProgramTemplateDto,
} from '../../components/workout-planner';
import { AuthUnavailable, requireProfile } from '../auth/session';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  return publicMetadata(
    '/ke-hoach-tap',
    'Kế hoạch tập luyện — SmartGym',
    'Chọn lộ trình tập luyện chuẩn hóa từ thư viện SmartGym, tùy chỉnh bài tập, lưu thành chương trình tập cá nhân, đặt lịch tự động và ghi nhật ký.',
  );
}

export default async function WorkoutPlansLandingPage({
  searchParams,
}: {
  searchParams: Promise<{ template?: string | string[]; add?: string | string[] }>;
}) {
  const profile = await requireProfile('/ke-hoach-tap');
  if (!profile) return <AuthUnavailable retry="/ke-hoach-tap" />;
  const params = await searchParams;
  const rawTemplate = Array.isArray(params.template) ? params.template[0] : params.template;
  const initialTemplateId =
    typeof rawTemplate === 'string' && /^[a-z][a-z0-9_-]{1,63}$/.test(rawTemplate)
      ? rawTemplate
      : undefined;
  const rawAdd = Array.isArray(params.add) ? params.add[0] : params.add;
  const initialAddExerciseId =
    typeof rawAdd === 'string' && /^[a-z][a-z0-9_]{0,79}$/.test(rawAdd)
      ? rawAdd
      : undefined;

  if (initialAddExerciseId) {
    redirect(`/ke-hoach-tap/tu-tao?add=${encodeURIComponent(initialAddExerciseId)}`);
  }
  if (initialTemplateId) {
    redirect(`/ke-hoach-tap/${encodeURIComponent(initialTemplateId)}`);
  }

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

  return (
    <WorkoutPlanner
      initialTemplates={templates}
      initialCategories={categories}
      initialTemplateId={initialTemplateId}
      initialAddExerciseId={initialAddExerciseId}
      catalogExercises={exercises}
      poseLinks={poseLinks}
      userTimeZone={profile.timeZone || 'Asia/Ho_Chi_Minh'}
    />
  );
}
