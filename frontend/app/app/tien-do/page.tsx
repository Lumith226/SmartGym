import { requireProfile, AuthUnavailable } from '../../auth/session';
import { ProgressOverview } from '../../progress/progress-overview';
import { validZone } from '../../workout/time';
import { ButtonLink, PAGE, PageHeader } from '../../../components/ui/page-kit';

export const metadata = { title: 'Tiến độ tập luyện — SmartGym' };

export default async function ProgressPage() {
  const profile = await requireProfile('/app/tien-do');
  if (!profile) return <AuthUnavailable retry="/app/tien-do" />;
  const zone = validZone(profile.timeZone) ? profile.timeZone : 'Asia/Bangkok';
  return (
    <div className="pb-12">
      <PageHeader back={{ href: '/app', label: 'Tài khoản' }} title="Tiến độ"
        description="Xu hướng, kỷ lục từng bài và cân nặng theo thời gian."
        actions={<><ButtonLink href="/ke-hoach-tap" variant="primary">Bắt đầu tập</ButtonLink><ButtonLink href="/ket-qua-tap">Xem kết quả từng buổi</ButtonLink><ButtonLink href="/cong-cu">Công cụ BMI &amp; dinh dưỡng</ButtonLink></>} />
      <div className={`${PAGE} pt-6`}><ProgressOverview zone={zone} /></div>
    </div>
  );
}
