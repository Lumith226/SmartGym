import { AuthUnavailable, requireProfile } from '../auth/session';
import { ProgressTabs } from '../../components/progress-tabs';
import { LogList } from '../progress/log-list';
import { validZone } from '../workout/time';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Kết quả tập — SmartGym',
  robots: { index: false, follow: false },
};

/** Every finished session (with or without AI) is saved here by itself. */
export default async function TrainingResultsPage() {
  const profile = await requireProfile('/ket-qua-tap');
  if (!profile) return <AuthUnavailable retry="/ket-qua-tap" />;
  const zone = validZone(profile.timeZone) ? profile.timeZone : 'Asia/Bangkok';
  return (
    <div className="w-full pb-6">
      <ProgressTabs current="/ket-qua-tap" />
      <div className="p-3">
      <LogList key={profile.id} zone={zone} />
      </div>
    </div>
  );
}
