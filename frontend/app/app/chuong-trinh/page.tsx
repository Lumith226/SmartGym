import { redirect } from 'next/navigation';
import { AuthUnavailable, requireProfile } from '../../auth/session';
import { PlanList } from '../../workout/plans';

export const metadata = { title: 'Kế hoạch tập luyện — SmartGym' };

export default async function PlansPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const archived = query.status === 'ARCHIVED';
  const returnPath = '/app/chuong-trinh' + (archived ? '?status=ARCHIVED' : '');
  const profile = await requireProfile(returnPath);
  if (!profile) return <AuthUnavailable retry={returnPath} />;
  if (archived) return (
    <section className="mx-auto w-full max-w-5xl space-y-5 px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold">Chương trình đã lưu trữ</h1>
      <PlanList status="ARCHIVED" cursor={typeof query.cursor === 'string' ? query.cursor : undefined} />
    </section>
  );
  redirect('/ke-hoach-tap');
}
