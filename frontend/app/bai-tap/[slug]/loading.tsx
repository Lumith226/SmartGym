import { Skeleton } from '../../../components/ui/skeleton';

export default function ExerciseDetailLoading() {
  return (
    <div
      className="mx-auto w-full max-w-[1240px] space-y-6 px-4 pt-6 pb-20 sm:px-6 lg:px-10"
      aria-busy="true"
      aria-label="Đang tải chi tiết bài tập"
    >
      <Skeleton className="h-4 w-56 rounded-[4px]" />

      {/* Hero Card Skeleton */}
      <div className="grid gap-6 rounded-[10px] border border-border bg-card p-5 sm:p-6 md:grid-cols-[260px_minmax(0,1fr)] lg:grid-cols-[300px_minmax(0,1fr)]">
        <Skeleton className="aspect-[4/3] w-full rounded-[8px] md:min-h-[210px]" />
        <div className="flex flex-col justify-between gap-4 py-0.5">
          <div className="space-y-3">
            <div className="flex gap-2">
              <Skeleton className="h-5 w-24 rounded-[4px]" />
              <Skeleton className="h-5 w-20 rounded-[4px]" />
            </div>
            <Skeleton className="h-10 w-2/3 rounded-[4px]" />
            <Skeleton className="h-4 w-full max-w-xl rounded-[4px]" />
          </div>
          <div className="flex gap-2.5 pt-1">
            <Skeleton className="h-10 w-44 rounded-[4px]" />
            <Skeleton className="h-10 w-36 rounded-[4px]" />
          </div>
        </div>
      </div>

      {/* Asymmetric 8/4 Body Skeleton */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          <div className="space-y-6 lg:col-span-8">
            <div className="space-y-4 rounded-[10px] border border-border bg-card p-5">
              <Skeleton className="h-5 w-40 rounded-[4px]" />
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full rounded-[4px]" />
              ))}
            </div>
            <div className="space-y-3 rounded-[10px] border border-border bg-card p-5">
              <Skeleton className="h-5 w-36 rounded-[4px]" />
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-8 w-full rounded-[4px]" />
              ))}
            </div>
          </div>

          <div className="space-y-6 lg:col-span-4">
            <div className="space-y-4 rounded-[10px] border border-border bg-card p-5">
              <Skeleton className="h-5 w-36 rounded-[4px]" />
              <Skeleton className="h-11 w-full rounded-[6px]" />
              <div className="grid grid-cols-4 gap-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-11 w-full rounded-[6px]" />
                ))}
              </div>
              <Skeleton className="h-16 w-full rounded-[8px]" />
            </div>
            <div className="space-y-3 rounded-[10px] border border-border bg-card p-5">
              <Skeleton className="h-5 w-40 rounded-[4px]" />
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-6 w-full rounded-[4px]" />
              ))}
            </div>
          </div>
      </div>
    </div>
  );
}
