import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { catalog } from '../../catalog';
import { publicMetadata } from '../../catalog-public';
import { ProgramWorkspace } from '../../../components/planner/program-workspace';
import type { ProgramTemplateDto } from '../../../components/planner/schedule-utils';
import { AuthUnavailable, requireProfile } from '../../auth/session';
import { loadPlannerData } from '../data';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const templates = await catalog('/api/v1/program-templates').catch(() => undefined);
  const found = Array.isArray(templates?.items) ? (templates.items as ProgramTemplateDto[]).find(t => t.id === id) : undefined;
  return publicMetadata(`/ke-hoach-tap/${id}`, (found?.title ?? 'Kế hoạch tập') + ' — SmartGym',
    'Xem lịch tập 7 ngày của kế hoạch, bắt đầu một buổi hoặc dùng kế hoạch làm kế hoạch của bạn trên SmartGym.');
}

/** A Catalog template, read-only; "Dùng kế hoạch này" copies it into the user's plans. */
export default async function TemplatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const profile = await requireProfile(`/ke-hoach-tap/${id}`);
  if (!profile) return <AuthUnavailable retry={`/ke-hoach-tap/${id}`} />;
  const data = await loadPlannerData();
  const template = data.templates.find(t => t.id === id);
  if (!template) notFound();
  return (
    <ProgramWorkspace mode={{ kind: 'template', template }} templates={data.templates} catalogExercises={data.exercises}
      poseLinks={data.poseLinks} muscleLabels={data.muscleLabels} ownerId={profile.id} userTimeZone={profile.timeZone || 'Asia/Ho_Chi_Minh'} />
  );
}
