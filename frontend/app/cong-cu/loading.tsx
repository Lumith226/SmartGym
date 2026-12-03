import { Skeleton } from '../../components/ui/skeleton';

export default function ToolsLoading() {
  return (
    <div className="mx-auto w-full max-w-[1800px] space-y-6" aria-busy="true" aria-label="Đang tải công cụ tính toán">
      <Skeleton className="h-9 w-64 rounded-[2px]" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Skeleton className="h-80 w-full rounded-[2px]" />
        <Skeleton className="h-80 w-full rounded-[2px]" />
      </div>
    </div>
  );
}
