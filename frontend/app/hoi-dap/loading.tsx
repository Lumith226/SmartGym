import { Skeleton } from '../../components/ui/skeleton';

export default function ChatLoading() {
  return (
    <div className="mx-auto flex h-full w-full max-w-4xl flex-col justify-between gap-6 px-4 py-8" aria-busy="true" aria-label="Đang tải trợ lý AI">
      <div className="space-y-4">
        <Skeleton className="h-8 w-72 rounded-[2px]" />
        <div className="grid gap-3 sm:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full rounded-[2px]" />
          ))}
        </div>
      </div>
      <Skeleton className="h-14 w-full rounded-[2px]" />
    </div>
  );
}
