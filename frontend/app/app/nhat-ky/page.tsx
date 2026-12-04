import { requireProfile, AuthUnavailable } from '../../auth/session';
import { LogList } from '../../progress/log-list';
import { validZone } from '../../workout/time';
import { ButtonLink, NARROW, PageHeader } from '../../../components/ui/page-kit';

export const metadata = { title: 'Nhật ký tập luyện — SmartGym' };

export default async function LogsPage() {
  const profile = await requireProfile('/app/nhat-ky');
  if (!profile) return <AuthUnavailable retry="/app/nhat-ky" />;
  const zone = validZone(profile.timeZone) ? profile.timeZone : 'Asia/Bangkok';
  return (
    <div className="pb-12">
      <PageHeader width={NARROW} back={{ href: '/app', label: 'Tài khoản' }} title="Nhật ký tập luyện"
        description="Các buổi đã hoàn thành: số hiệp, rep và mức tạ thực tế."
        actions={<><ButtonLink href="/app/nhat-ky/moi" variant="primary">+ Ghi buổi tập</ButtonLink><ButtonLink href="/app/tien-do">Tiến độ</ButtonLink></>} />
      <div className={`${NARROW} pt-6`}><LogList zone={zone} /></div>
    </div>
  );
}
