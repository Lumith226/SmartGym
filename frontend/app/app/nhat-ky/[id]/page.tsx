import { notFound } from 'next/navigation';
import { requireProfile, AuthUnavailable } from '../../../auth/session';
import { LogEditor } from '../../../progress/editor';
import { validZone } from '../../../workout/time';
import { NARROW, PageHeader } from '../../../../components/ui/page-kit';

export const metadata = { title: 'Nhật ký buổi tập — SmartGym' };

export default async function EditLog({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { id } = await params;
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id)) notFound();
  const path = '/app/nhat-ky/' + id;
  const profile = await requireProfile(path);
  if (!profile) return <AuthUnavailable retry={path} />;
  const q = await searchParams;
  return (
    <div>
      <PageHeader width={NARROW} back={{ href: '/app/nhat-ky', label: 'Nhật ký tập luyện' }} title="Chi tiết buổi tập" />
      <div className={`${NARROW} pt-6`}>
        <LogEditor id={id} saved={q.saved === '1'} zone={validZone(profile.timeZone) ? profile.timeZone : 'Asia/Bangkok'} now={new Date().toISOString()} />
      </div>
    </div>
  );
}
