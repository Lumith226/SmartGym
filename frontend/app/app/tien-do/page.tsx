import { requireProfile, AuthUnavailable } from '../../auth/session';
import { ProgressOverview } from '../../progress/progress-overview';
import { validZone } from '../../workout/time';
import { ProgressTabs } from '../../../components/progress-tabs';

export const metadata = { title: 'Tiến độ tập luyện — SmartGym' };

export default async function ProgressPage() {
  const profile = await requireProfile('/app/tien-do');
  if (!profile) return <AuthUnavailable retry="/app/tien-do" />;
  const zone = validZone(profile.timeZone) ? profile.timeZone : 'Asia/Bangkok';
  return (
    <div className="w-full pb-6">
      <h1 className="sr-only">Tiến độ tập luyện</h1>
      <ProgressTabs current="/app/tien-do" />
      <div className="p-3"><ProgressOverview zone={zone} /></div>
    </div>
  );
}
