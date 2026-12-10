import { Skeleton } from '../../components/ui/skeleton';

export default function AdminLoading() {
  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 p-6" aria-busy="true" aria-label="Đang tải trang quản trị">
      <div className="flex items-center justify-between gap-4">
        <Skeleton className="h-8 w-52" />
        <Skeleton className="h-10 w-36" />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-28 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-72 w-full rounded-xl" />
    </div>
  );
}
