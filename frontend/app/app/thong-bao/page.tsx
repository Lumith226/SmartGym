import { requireProfile, AuthUnavailable } from '../../auth/session';
import { Inbox } from '../../notifications/views';
import { validZone } from '../../workout/time';
import { ButtonLink, NARROW, PageHeader } from '../../../components/ui/page-kit';

export const metadata = { title: 'Thông báo — SmartGym' };

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const profile = await requireProfile('/app/thong-bao');
  if (!profile) return <AuthUnavailable retry="/app/thong-bao" />;
  const q = await searchParams, cursor = typeof q.cursor === 'string' ? q.cursor : undefined;
  return (
    <div className="pb-12">
      <PageHeader width={NARROW} back={{ href: '/app', label: 'Tài khoản' }} title="Thông báo" description="Nhắc buổi tập sắp diễn ra."
        actions={<><ButtonLink href="/app/cai-dat/thong-bao">Tùy chọn nhắc lịch</ButtonLink><ButtonLink href="/app/lich">Lịch tập</ButtonLink></>} />
      <div className={`${NARROW} pt-6`}>
        <Inbox unreadOnly={q.unreadOnly === 'true'} cursor={cursor} zone={validZone(profile.timeZone) ? profile.timeZone : 'Asia/Bangkok'} />
      </div>
    </div>
  );
}
