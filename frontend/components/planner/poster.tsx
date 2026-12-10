import { cn } from '../../lib/utils';
import { isRest, type PlannerDay } from './schedule-utils';

/** The name without what the facts already say (days per week, the note in brackets). */
export function planName(title: string) {
  return title
    .replace(/\((?!bản sao)[^)]*\)/gi, '')
    .replace(/\s*\d+\s*(ngày|buổi)(\s*\/\s*tuần)?/gi, '')
    .trim() || title;
}

/** Light plan card: large name, goal, one line of facts and the training days of the week. */
export function PlanCard({ title, caption, facts, days, image, badge }: {
  title: string; caption?: string; facts: string[]; days: PlannerDay[]; image?: string; badge?: string;
}) {
  return (
    <span className="relative flex h-full min-h-52 flex-col justify-center overflow-hidden bg-muted px-5 py-6 text-foreground">
      {image && <img src={image} alt="" loading="lazy" className="pointer-events-none absolute top-0 right-0 h-full w-2/5 object-contain opacity-35 mix-blend-multiply grayscale dark:mix-blend-screen" />}
      <span className="relative flex max-w-[75%] flex-col items-start gap-1">
        <span className="font-display text-4xl leading-[1.15] font-bold text-balance uppercase">{planName(title)}</span>
        {caption && <span className="line-clamp-2 font-display text-xl leading-tight uppercase">{caption}</span>}
        {badge && <span className="bg-primary px-2 py-0.5 font-display text-sm font-bold text-primary-foreground uppercase">{badge}</span>}
        <span className="font-display text-base text-muted-foreground uppercase">{facts.join(' · ')}</span>
        <span className="mt-1 flex gap-1" aria-hidden="true">
          {days.map(d => <span key={d.shortLabel} className={cn('h-1.5 w-5', isRest(d) ? 'bg-foreground/10' : 'bg-foreground/45')} />)}
        </span>
      </span>
    </span>
  );
}
