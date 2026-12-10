'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Play } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import {
  ActiveWorkoutSession,
  type ActiveExerciseInput,
} from '../../../components/active-workout-session';
import { toast } from '../../../lib/toast';

function isDurationExercise(slug: string, nameVi: string): boolean {
  const hay = `${slug} ${nameVi}`.toLowerCase();
  return /\b(plank|hold|giữ|treo|wall-sit|treo xà)\b/.test(hay);
}

export function QuickWorkoutButton({
  exerciseId,
  slug,
  nameVi,
  defaultSets,
  restSeconds,
  poseId,
  primary,
}: {
  exerciseId: string;
  slug: string;
  nameVi: string;
  defaultSets: number;
  restSeconds: number;
  poseId?: string;
  primary: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [ownerId, setOwnerId] = React.useState<string>('member');

  React.useEffect(() => {
    if (!open) return;
    fetch('/api/v1/me', { credentials: 'include', cache: 'no-store' })
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (data?.id) setOwnerId(String(data.id));
      })
      .catch(() => {});
  }, [open]);

  const exercises = React.useMemo<ActiveExerciseInput[]>(() => {
    const durationMode = isDurationExercise(slug, nameVi);
    return [
      {
        exerciseId,
        slug,
        nameVi,
        sets: Math.max(1, Math.min(8, defaultSets || 3)),
        ...(durationMode ? { targetDurationSeconds: 45 } : { targetReps: 12 }),
        restSeconds: restSeconds ?? 60,
      },
    ];
  }, [exerciseId, slug, nameVi, defaultSets, restSeconds]);

  return (
    <>
      <Button
        type="button"
        variant={primary ? 'default' : 'outline'}
        onClick={() => setOpen(true)}
        className={
          primary
            ? 'h-10 rounded-[4px] bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary/85'
            : 'h-10 rounded-[4px] px-4 text-sm font-semibold'
        }
      >
        <Play className="size-4" aria-hidden="true" />
        <span>Bắt đầu tập</span>
      </Button>

      {open && (
        <ActiveWorkoutSession
          templateTitle="Tập tự do"
          dayLabel="Bài tập đơn"
          dayTitle={nameVi}
          exercises={exercises}
          historyMap={{}}
          poseLinks={poseId ? { [exerciseId]: poseId } : {}}
          ownerId={ownerId}
          storageKey={`quick:${exerciseId}`}
          onClose={() => setOpen(false)}
          onSaved={logId => {
            setOpen(false);
            toast.success('Đã lưu buổi tập!', 'Xem chi tiết trong Kết quả tập.');
            router.push('/ket-qua-tap/' + logId);
          }}
        />
      )}
    </>
  );
}
