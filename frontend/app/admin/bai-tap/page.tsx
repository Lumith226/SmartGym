import { CmsHeading } from '../cms-design';
import { AdminStatsCards } from '../admin-stats';
import { ExerciseList } from '../exercise-list';
import { catalog, type TaxonomyItem } from '../../catalog';

export default async function AdminExercises({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const read = (name: string) => (typeof params[name] === 'string' ? params[name] : undefined);
  const search = read('q')?.trim().slice(0, 100),
    status = ['DRAFT', 'PUBLISHED', 'ARCHIVED'].find(value => value === read('status')),
    sort = ['updated_desc', 'name_asc'].find(value => value === read('sort'));
  const id = (name: string) => /^[a-z][a-z0-9_-]{0,79}$/.test(read(name) ?? '') ? read(name) : undefined;
  const muscle = id('muscle'), equipmentId = id('equipment'),
    difficulty = ['1', '2', '3', '4', '5'].find(value => value === read('difficulty'));
  const requestedPage = read('page') ?? '';
  const page = /^[1-9][0-9]{0,8}$/.test(requestedPage) ? Number(requestedPage) : 1;
  const [groups, equipment] = await Promise.all([
    catalog('/api/v1/muscle-groups').then(data => data.items as TaxonomyItem[]).catch(() => undefined),
    catalog('/api/v1/equipment').then(data => data.items as TaxonomyItem[]).catch(() => undefined),
  ]);
  const muscleLabels = Object.fromEntries((groups ?? []).map(group => [group.id, group.labelVi]));

  return (
    <section className="space-y-6 w-full pb-8">
      <CmsHeading title="Kho bài tập" description="Quản lý bài tập, bản nháp và nội dung đang hiển thị trong thư viện." />
      <ExerciseList
        key={JSON.stringify([search, status, sort, muscle, equipmentId, difficulty])}
        {...{ search, status, sort, page, muscleLabels, muscle, difficulty }}
        equipment={equipmentId}
        equipmentLabels={Object.fromEntries((equipment ?? []).map(item => [item.id, item.labelVi]))}
        stats={<AdminStatsCards groups={groups?.length} equipment={equipment?.length} />}
      />
    </section>
  );
}
