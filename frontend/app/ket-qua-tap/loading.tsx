import { Skeleton } from '../../components/ui/skeleton';

export default function TrainingResultsLoading() {
  return (
    <div className="grid w-full items-start gap-3 p-3 lg:grid-cols-[17rem_minmax(0,1fr)]" aria-busy="true" aria-label="Đang tải kết quả tập">
      <Skeleton className="h-96 w-full" />
      <div className="space-y-3">
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-28 w-full" />
      </div>
    </div>
  );
}
