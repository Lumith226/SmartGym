import { Skeleton } from '../../components/ui/skeleton';

export default function WorkoutPlanLoading() {
  return (
    <div className="mx-auto w-full max-w-[1800px] space-y-6" aria-busy="true" aria-label="Đang tải kế hoạch tập">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Skeleton className="h-9 w-60 rounded-[2px]" />
        <Skeleton className="h-10 w-40 rounded-[2px]" />
      </div>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-44 w-full rounded-[2px]" />
        ))}
      </div>
    </div>
  );
}
