import { Skeleton } from '../../components/ui/skeleton';

export default function TrainingResultsLoading() {
  return (
    <div className="mx-auto w-full max-w-[1800px] space-y-6" aria-busy="true" aria-label="Đang tải kết quả tập">
      <Skeleton className="h-9 w-56 rounded-[2px]" />
      <div className="grid gap-4 sm:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-28 w-full rounded-[2px]" />
        ))}
      </div>
      <Skeleton className="h-72 w-full rounded-[2px]" />
    </div>
  );
}
