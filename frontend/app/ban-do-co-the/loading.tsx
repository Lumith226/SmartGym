import { Skeleton } from '../../components/ui/skeleton';

export default function BodyMapLoading() {
  return (
    <div className="mx-auto w-full max-w-[1800px] space-y-6" aria-busy="true" aria-label="Đang tải bản đồ cơ thể 3D">
      <div className="space-y-2">
        <Skeleton className="h-8 w-64 rounded-[2px]" />
        <Skeleton className="h-4 w-96 max-w-full rounded-[2px]" />
      </div>
      <div className="grid gap-6 lg:grid-cols-12">
        <Skeleton className="h-[520px] w-full rounded-[2px] lg:col-span-7" />
        <div className="space-y-3 lg:col-span-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full rounded-[2px]" />
          ))}
        </div>
      </div>
    </div>
  );
}
