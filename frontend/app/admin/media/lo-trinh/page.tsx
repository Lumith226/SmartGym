import { CmsHeading } from '../../cms-design';
import { catalog } from '../../../catalog';
import { imageOf } from '../../../../components/planner/schedule-utils';
import type { ExerciseCard } from '../../../catalog';
import { ProgramCovers } from './program-covers';

export const metadata = { title: 'Thư viện lộ trình — SmartGym Admin' };

export const dynamic = 'force-dynamic';

export default async function ProgramLibraryPage() {
  const exercises = await catalog('/api/v1/exercises?limit=100').then(data => data.items as ExerciseCard[]).catch(() => [] as ExerciseCard[]);
  const images = Object.fromEntries(exercises.flatMap(exercise => { const url = imageOf(exercise); return url ? [[exercise.id, url]] : []; }));
  return (
    <section className="space-y-5 pb-8">
      <CmsHeading title="Thư viện lộ trình" description="Ảnh bìa của các lộ trình mẫu. Đổi ảnh bìa trong hộp sửa của từng lộ trình." />
      <ProgramCovers images={images} />
    </section>
  );
}
