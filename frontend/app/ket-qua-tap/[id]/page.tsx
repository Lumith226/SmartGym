import { notFound } from 'next/navigation';
import { AuthUnavailable, requireProfile } from '../../auth/session';
import { validZone } from '../../workout/time';
import { NARROW } from '../../../components/ui/page-kit';
import { ResultDetail } from '../result-detail';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Chi tiết kết quả tập — SmartGym', robots: { index: false, follow: false } };

export default async function ResultPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) notFound();
  const path = '/ket-qua-tap/' + id;
  const profile = await requireProfile(path);
  if (!profile) return <AuthUnavailable retry={path} />;
  const q = await searchParams;
  const zone = validZone(profile.timeZone) ? profile.timeZone : 'Asia/Bangkok';
  return (
    <div className={`${NARROW} py-6 pb-14`}>
      <ResultDetail key={id} id={id} saved={q.saved === '1'} zone={zone} />
    </div>
  );
}
