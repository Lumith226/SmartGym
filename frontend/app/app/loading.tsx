import { Skeleton } from '../../components/ui/skeleton';

export default function AppLoading() {
  return (
    <div className="mx-auto grid max-w-[1120px] gap-8" aria-busy="true" aria-label="Đang tải không gian cá nhân">
      <div className="rounded-2xl border border-border bg-card p-5 sm:p-8 space-y-4">
        <div className="flex items-center gap-4">
          <Skeleton className="size-12 rounded-xl sm:size-14" />
          <div className="space-y-2">
            <Skeleton className="h-7 w-48" />
            <Skeleton className="h-4 w-36" />
          </div>
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-11 w-36 rounded-md" />
          <Skeleton className="h-11 w-32 rounded-md" />
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-24 rounded-xl" />
        ))}
      </div>
    </div>
  );
}
