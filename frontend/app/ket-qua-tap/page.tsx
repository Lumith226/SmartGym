import { BarChart3, Play } from 'lucide-react';
import { AuthUnavailable, requireProfile } from '../auth/session';
import { LogList } from '../progress/log-list';
import { validZone } from '../workout/time';
import { ButtonLink, PAGE } from '../../components/ui/page-kit';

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
    <div className={`${PAGE} pb-14 pt-6 sm:pt-8`}>
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">Kết quả tập</h1>
          <p className="mt-1 text-sm text-muted-foreground">Lịch sử buổi tập và đánh giá kỹ thuật.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ButtonLink href="/ke-hoach-tap" variant="primary">
            <Play size={15} aria-hidden="true" />
            Bắt đầu tập
          </ButtonLink>
          <ButtonLink href="/app/tien-do">
            <BarChart3 size={15} aria-hidden="true" />
            Tiến độ
          </ButtonLink>
        </div>
      </header>
      <LogList key={profile.id} zone={zone} />
    </div>
  );
}
