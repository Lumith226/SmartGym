import { Camera } from 'lucide-react';

/** Marks an exercise the AI training room can count. Information only: the room is entered from a running session. */
export function PoseBadge() {
  return (
    <span title="Bài này tập được trong Phòng tập AI" className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-[12px] font-semibold text-primary-ink dark:text-primary-ink">
      <Camera size={11} aria-hidden="true" />Phòng tập AI
    </span>
  );
}
