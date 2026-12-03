import { redirect } from 'next/navigation';
import { AuthUnavailable, requireProfile } from '../../auth/session';

export const metadata = { title: 'Kế hoạch tập luyện — SmartGym' };

export default async function PlansPage() {
  const profile = await requireProfile('/app/chuong-trinh');
  if (!profile) return <AuthUnavailable retry="/app/chuong-trinh" />;
  redirect('/ke-hoach-tap');
}
