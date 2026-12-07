import { PAGE } from '../../components/ui/page-kit';
import { Skeleton } from '../../components/ui/skeleton';

export default function TrainingResultsLoading() {
  return (
    <div className={`${PAGE} space-y-5 pb-14 pt-6 sm:pt-8`} aria-busy="true" aria-label="Đang tải kết quả tập">
      <div className="space-y-2">
        <Skeleton className="h-9 w-48 rounded-lg" />
        <Skeleton className="h-4 w-72 max-w-full rounded-md" />
      </div>
      <Skeleton className="h-24 w-full rounded-xl" />
      <Skeleton className="h-10 w-full rounded-lg" />
      <Skeleton className="h-72 w-full rounded-xl" />
    </div>
  );
}
