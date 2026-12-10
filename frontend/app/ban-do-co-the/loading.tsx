import { Skeleton } from '../../components/ui/skeleton';

export default function BodyMapLoading() {
  return (
    <div
      className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col justify-center px-4 py-6 sm:px-6 lg:px-10"
      aria-busy="true"
      aria-label="Đang tải bản đồ cơ thể"
    >
      <div className="grid w-full grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_366px] lg:gap-10">
        <div className="flex items-center justify-center gap-6 lg:gap-8">
          <Skeleton className="h-[620px] w-[260px] rounded-[10px]" />
          <Skeleton className="hidden h-[620px] w-[260px] rounded-[10px] sm:block" />
        </div>
        <div className="overflow-hidden rounded-[10px] border border-border bg-card">
          <Skeleton className="h-12 w-full rounded-none" />
          <div className="space-y-3 p-4">
            <Skeleton className="h-5 w-36 rounded-[4px]" />
            <div className="grid grid-cols-2 gap-2 pt-1">
              {Array.from({ length: 10 }).map((_, i) => (
                <Skeleton key={i} className="h-9 w-full rounded-[6px]" />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
