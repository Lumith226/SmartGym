import { Skeleton } from '../../components/ui/skeleton';

export default function ExerciseLibraryLoading() {
  return (
    <div
      className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col px-4 pt-6 pb-16 sm:px-6 lg:px-10"
      aria-busy="true"
      aria-label="Đang tải thư viện bài tập"
    >
      {/* Top Title + Search/Sort Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5">
        <div className="space-y-2">
          <Skeleton className="h-8 w-56 rounded-[4px]" />
          <Skeleton className="h-4 w-36 rounded-[4px]" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-9 w-56 rounded-[4px]" />
          <Skeleton className="h-9 w-40 rounded-[4px]" />
          <Skeleton className="h-9 w-20 rounded-[4px]" />
        </div>
      </div>

      {/* 1-Row Filter Dropdown Bar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-border py-3.5">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-9 w-28 rounded-[4px]" />
        ))}
      </div>

      {/* 5-Column Boostcamp Card Grid */}
      <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {Array.from({ length: 10 }).map((_, i) => (
          <div
            key={i}
            className="flex flex-col overflow-hidden rounded-[10px] border border-border bg-card"
          >
            <Skeleton className="aspect-square w-full rounded-none" />
            <div className="space-y-2.5 p-3.5">
              <Skeleton className="h-4 w-16 rounded-[4px]" />
              <Skeleton className="h-5 w-4/5 rounded-[4px]" />
              <Skeleton className="h-3.5 w-3/5 rounded-[4px]" />
              <div className="flex items-center justify-between border-t border-border/70 pt-2.5">
                <Skeleton className="h-3.5 w-14 rounded-[4px]" />
                <Skeleton className="h-3.5 w-12 rounded-[4px]" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
