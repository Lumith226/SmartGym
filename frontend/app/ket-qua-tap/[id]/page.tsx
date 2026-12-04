import { notFound } from 'next/navigation';
import { AuthUnavailable, requireProfile } from '../../auth/session';
import { AiLogDetail } from '../ai-log-detail';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Kết quả tập AI — SmartGym', robots: { index: false, follow: false } };

export default async function AiLogPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) notFound();
  const path = '/ket-qua-tap/' + id;
  if (!await requireProfile(path)) return <AuthUnavailable retry={path} />;
  return <AiLogDetail key={id} id={id} />;
}
