import { notFound } from 'next/navigation';
import { requireProfile, AuthUnavailable } from '../../../../auth/session';
import { OccurrenceDetail } from '../../../../workout/occurrence';
import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import { PAGE } from '../../../../../components/ui/page-kit';
import { catalog, type ExerciseCard } from '../../../../catalog';
import { readExercisePoseLinks } from '../../../../exercise-pose';

export const metadata = { title: 'Chi tiết buổi tập — SmartGym' };

export default async function OccurrencePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id)) notFound();
  const path = '/app/lich/buoi/' + id;
  const profile = await requireProfile(path);
  if (!profile) return <AuthUnavailable retry={path} />;
  const [exercises, poseLinks] = await Promise.all([
    catalog('/api/v1/exercises?limit=100&sort=name')
      .then(data => (Array.isArray(data.items) ? data.items as ExerciseCard[] : []))
      .catch(() => []),
    readExercisePoseLinks().catch(() => ({})),
  ]);

  return (
    <div className="pb-12">
      <div className={`${PAGE} workout pt-4`}>
        <Link href="/app/lich" className="-ml-1 mb-3 inline-flex min-h-11 items-center gap-1 px-1 text-sm font-semibold text-muted-foreground no-underline hover:text-foreground"><ChevronLeft size={16} aria-hidden="true" />Lịch tập</Link>
        <OccurrenceDetail id={id} catalogExercises={exercises} poseLinks={poseLinks} ownerId={profile.id} />
      </div>
    </div>
  );
}
