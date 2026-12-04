import { requireProfile, AuthUnavailable } from '../../../auth/session';
import { PreferencesForm } from '../../../notifications/views';
import { NARROW, PageHeader } from '../../../../components/ui/page-kit';

export const metadata = { title: 'Tùy chọn nhắc lịch — SmartGym' };

export default async function PreferencesPage() {
  const profile = await requireProfile('/app/cai-dat/thong-bao');
  if (!profile) return <AuthUnavailable retry="/app/cai-dat/thong-bao" />;
  return (
    <div className="pb-12">
      <PageHeader width={NARROW} back={{ href: '/app/thong-bao', label: 'Thông báo' }} title="Tùy chọn nhắc lịch"
        description="Chọn nơi nhận nhắc và báo trước bao lâu trước mỗi buổi tập." />
      <div className={`${NARROW} pt-6`}><PreferencesForm /></div>
    </div>
  );
}
