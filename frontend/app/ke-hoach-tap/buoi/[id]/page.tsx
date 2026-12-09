import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { requireProfile, AuthUnavailable } from '../../../auth/session';
import { PlanEditor } from '../../../workout/plans';
import { Card } from '../../../../components/ui/card';

export const metadata = { title: 'Chỉnh sửa kế hoạch — SmartGym' };

export default async function EditPlan({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id)) notFound();
  const path = '/ke-hoach-tap/buoi/' + id;
  if (!(await requireProfile(path))) return <AuthUnavailable retry={path} />;

  return (
    <div className="w-full space-y-6 p-2.5 pb-16">
      <header className="flex flex-col gap-2">
        <Link
          href="/ke-hoach-tap/cua-toi"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline self-start"
        >
          <ArrowLeft className="size-3.5" />
          Về kế hoạch của tôi
        </Link>
        <h1 className="text-3xl font-bold text-foreground">Chỉnh sửa buổi tập</h1>
        <p className="text-sm text-muted-foreground">Cập nhật tên, bài tập và cấu trúc buổi tập.</p>
      </header>

      <Card className="workout p-6 sm:p-8">
        <PlanEditor id={id} />
      </Card>
    </div>
  );
}
