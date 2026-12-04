import { notFound } from 'next/navigation';
import { requireProfile, AuthUnavailable } from '../../../auth/session';
import { LogEditor } from '../../../progress/editor';
import { validZone } from '../../../workout/time';
import { NARROW, PageHeader } from '../../../../components/ui/page-kit';

export const metadata = { title: 'Ghi buổi tập — SmartGym' };

export default async function NewLog({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const profile = await requireProfile('/app/nhat-ky/moi');
  if (!profile) return <AuthUnavailable retry="/app/nhat-ky/moi" />;
  const q = await searchParams;
  if (q.occurrenceId !== undefined && (typeof q.occurrenceId !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(q.occurrenceId))) notFound();
  return (
    <div>
      <PageHeader width={NARROW} back={{ href: '/app/nhat-ky', label: 'Nhật ký tập luyện' }} title="Ghi buổi tập"
        description={q.occurrenceId ? 'Ghi kết quả thực tế của buổi trong lịch.' : 'Ghi lại một buổi tập bạn đã hoàn thành.'} />
      <div className={`${NARROW} pt-6`}>
        <LogEditor occurrenceId={q.occurrenceId as string | undefined} zone={validZone(profile.timeZone) ? profile.timeZone : 'Asia/Bangkok'} now={new Date().toISOString()} />
      </div>
    </div>
  );
}
