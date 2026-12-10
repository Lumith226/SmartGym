import { Skeleton } from '../../../components/ui/skeleton';

export default function TapAiLoading() {
  return (
    <div className="mx-auto w-full max-w-[1800px] space-y-5 px-4 py-6 sm:px-6 lg:px-10" aria-busy="true" aria-label="Đang tải phòng tập AI">
      <div className="flex flex-wrap gap-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-10 w-36 rounded-[2px]" />
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-12">
        <Skeleton className="h-[460px] w-full rounded-[2px] lg:col-span-8" />
        <div className="space-y-4 lg:col-span-4">
          <Skeleton className="h-36 w-full rounded-[2px]" />
          <Skeleton className="h-44 w-full rounded-[2px]" />
          <Skeleton className="h-28 w-full rounded-[2px]" />
        </div>
      </div>
    </div>
  );
}
