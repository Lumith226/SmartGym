import { Skeleton } from '../../components/ui/skeleton';

export default function ToolsLoading() {
  return (
    <div
      className="mx-auto w-full max-w-[1240px] space-y-6 pb-12"
      aria-busy="true"
      aria-label="Đang tải công cụ tính toán"
    >
      <div className="flex flex-col gap-4 border-b border-border pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-2">
          <Skeleton className="h-8 w-64 rounded-[4px]" />
          <Skeleton className="h-4 w-96 max-w-full rounded-[4px]" />
        </div>
        <Skeleton className="h-10 w-80 max-w-full rounded-[6px]" />
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
        <Skeleton className="h-[360px] w-full rounded-[10px] md:col-span-5" />
        <Skeleton className="h-[360px] w-full rounded-[10px] md:col-span-7" />
      </div>

      <Skeleton className="h-16 w-full rounded-[10px]" />
    </div>
  );
}
