'use client';

import * as React from 'react';
import Link from 'next/link';
import { Search, X } from 'lucide-react';
import type { ExerciseCard } from '../../app/catalog';
import { cn } from '../../lib/utils';
import { PlanCard } from './poster';
import { programDays, programsApi, type WorkoutProgram } from './programs-api';
import { coverOf, isRest, templateDays, todayContext, WEEK, type ProgramCategoryDto, type ProgramTemplateDto } from './schedule-utils';
import { useTrainingHistory } from './use-training-history';
import { Button, ButtonLink, FIELD } from '../ui/page-kit';

/** Lower case without Vietnamese marks, so "nguc" finds "Ngực". */
const fold = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
const isHome = (p: ProgramTemplateDto) => /nhà|bodyweight|không cần/i.test(`${p.title} ${p.equipmentSummary ?? ''}`);
const PAGE_SIZE = 12;
type Facet = { key: string; title: string; options: [string, (p: ProgramTemplateDto) => boolean][] };

/** /ke-hoach-tap: filters on the left, program posters on the right. */
export function LibraryView({ templates, categories, catalogExercises, muscleLabels = {} }: {
  templates: ProgramTemplateDto[];
  categories: ProgramCategoryDto[];
  catalogExercises: ExerciseCard[];
  muscleLabels?: Record<string, string>;
}) {
  const byId = React.useMemo(() => new Map(catalogExercises.map(e => [e.id, e])), [catalogExercises]);
  const { goal } = useTrainingHistory();
  // Templates the user has put in the calendar, so their cards can say "in use".
  const [inUse, setInUse] = React.useState<Set<string>>(() => new Set());
  const [current, setCurrent] = React.useState<WorkoutProgram | null>(null);
  const [mine, setMine] = React.useState<number>();
  // Set after mount: the server does not know the user's weekday.
  const [today, setToday] = React.useState(-1);
  React.useEffect(() => {
    setToday(todayContext(Intl.DateTimeFormat().resolvedOptions().timeZone).todayDayIndex);
    void programsApi.list('ACTIVE').then(res => {
      if (!res.ok) return;
      setMine(res.data?.items?.length ?? 0);
      const scheduled = (res.data?.items ?? []).filter(p => p.schedule);
      setInUse(new Set(scheduled.filter(p => p.sourceTemplateId).map(p => p.sourceTemplateId!)));
      setCurrent(scheduled[0] ?? null);
    });
  }, []);
  const [query, setQuery] = React.useState('');
  const [checked, setChecked] = React.useState<Set<string>>(() => new Set());

  const recommended = goal ? (templates.find(t => t.recommendedTier === goal.recommendedTemplateId) ?? templates.find(t => t.id === goal.recommendedTemplateId))?.id : undefined;
  // Search covers the template's text, its exercises and their muscle groups, as the placeholder says.
  const haystack = React.useMemo(() => new Map(templates.map(p => {
    const exercises = templateDays(p.schedule).flatMap(d => d.exercises.map(e => byId.get(e.exerciseId)));
    const words = exercises.flatMap(e => e ? [e.nameVi, ...(e.primaryMuscleIds ?? []).map(m => muscleLabels[m] ?? ''), ...(e.secondaryMuscleIds ?? []).map(m => muscleLabels[m] ?? '')] : []);
    return [p.id, fold(`${p.title} ${p.subtitle} ${p.level} ${p.focus} ${p.equipmentSummary ?? ''} ${isHome(p) ? 'tại nhà' : ''} ${words.join(' ')}`)];
  })), [templates, byId, muscleLabels]);
  const facets: Facet[] = [
    { key: 'type', title: 'Nhóm', options: categories.filter(c => c.isActive).map(c => [c.nameVi, (p: ProgramTemplateDto) => (p.categoryIds ?? []).includes(c.id)]) },
    { key: 'level', title: 'Trình độ', options: [...new Set(templates.map(t => t.level))].map(level => [level, (p: ProgramTemplateDto) => p.level === level]) },
    { key: 'days', title: 'Số buổi mỗi tuần', options: [...new Set(templates.map(t => t.daysPerWeek))].sort((a, b) => a - b).map(n => [`${n} buổi`, (p: ProgramTemplateDto) => p.daysPerWeek === n]) },
    { key: 'place', title: 'Nơi tập', options: [['Tại nhà', isHome], ['Phòng gym', p => !isHome(p)]] },
  ];
  // Phones show the posters first; the groups open on request.
  const [open, setOpen] = React.useState(false);
  const toggle = (id: string) => setChecked(cur => { const next = new Set(cur); if (!next.delete(id)) next.add(id); return next; });
  const q = fold(query.trim());
  // Any option inside a group, every group together.
  const shown = templates.filter(p =>
    (!q || q.split(/\s+/).every(word => haystack.get(p.id)?.includes(word))) &&
    facets.every(f => {
      const on = f.options.filter(([label]) => checked.has(`${f.key}:${label}`));
      return !on.length || on.some(([, match]) => match(p));
    }),
  ).sort((a, b) => Number(b.id === recommended) - Number(a.id === recommended) || Number(Boolean(b.isFeatured)) - Number(Boolean(a.isFeatured)));
  const filtering = Boolean(q) || checked.size > 0;
  const clear = () => { setQuery(''); setChecked(new Set()); };
  const [page, setPage] = React.useState(1);
  // A new search or filter starts again from the first page.
  React.useEffect(() => setPage(1), [query, checked]);
  const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const current_ = Math.min(page, pages);
  const visible = shown.slice((current_ - 1) * PAGE_SIZE, current_ * PAGE_SIZE);
  const goTo = (to: number) => { setPage(to); window.scrollTo({ top: 0 }); document.getElementById('noi-dung-chinh')?.scrollTo({ top: 0 }); };

  const week = current ? programDays(current, byId) : [];
  const next = week.length ? [...week.slice(Math.max(today, 0)), ...week].find(d => !isRest(d)) : undefined;

  return (
    <div className="grid w-full content-start items-start gap-3 p-3 lg:grid-cols-[17rem_1fr]">
      <aside aria-label="Bộ lọc kế hoạch" className="bg-muted p-4">
        <h1 className="text-2xl font-bold text-foreground">Kế hoạch tập</h1>
        <p role="status" className="text-sm text-muted-foreground"><b className="text-lg text-foreground tabular-nums">{shown.length}</b> kế hoạch</p>
        <Link href="/ke-hoach-tap/cua-toi" className="mt-3 flex min-h-12 items-center justify-center gap-3 bg-primary px-3 font-display text-xl font-bold text-primary-foreground uppercase no-underline hover:opacity-90">
          Kế hoạch của tôi
          {mine !== undefined && <span className="min-w-8 bg-primary-foreground px-2 text-center text-lg text-primary tabular-nums">{mine}</span>}
        </Link>
        <div className="relative mt-3">
          <Search size={15} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground" />
          <input type="search" value={query} onChange={e => setQuery(e.target.value)} aria-label="Tìm kế hoạch" placeholder="Tìm kế hoạch, nhóm cơ..." className={cn(FIELD, 'h-11 pl-9')} />
        </div>
        <button type="button" aria-expanded={open} onClick={() => setOpen(v => !v)} className="mt-3 h-10 w-full cursor-pointer border border-border bg-card text-sm font-semibold lg:hidden">
          {open ? 'Ẩn bộ lọc' : `Bộ lọc${checked.size ? ` (${checked.size})` : ''}`}
        </button>
        <div className={cn(!open && 'max-lg:hidden')}>
        {facets.map(f => (
          <fieldset key={f.key} className="mt-4 border-t border-border pt-3">
            <legend className="float-left mb-2 w-full font-display text-xl font-normal text-muted-foreground uppercase">{f.title}</legend>
            {f.options.map(([label, match]) => (
              <label key={label} className="clear-both flex cursor-pointer items-center gap-2 py-1 text-sm">
                <input type="checkbox" checked={checked.has(`${f.key}:${label}`)} onChange={() => toggle(`${f.key}:${label}`)} className="size-4 accent-primary" />
                <span className="flex-1">{label}</span>
                <span className="text-xs text-muted-foreground tabular-nums">{templates.filter(match).length}</span>
              </label>
            ))}
          </fieldset>
        ))}
        </div>
        {filtering && <button type="button" onClick={clear} className="mt-4 inline-flex cursor-pointer items-center gap-1.5 text-sm font-semibold text-primary-ink"><X size={14} aria-hidden="true" /> Xóa bộ lọc</button>}
      </aside>

      <div className="min-w-0 space-y-3">
        {current && !filtering && (
          <section aria-label="Kế hoạch đang tập" className="flex flex-wrap items-center justify-between gap-4 border-l-4 border-primary bg-muted p-4">
            <div className="min-w-0">
              <p className="text-xs font-bold text-primary-ink uppercase">Đang tập</p>
              <h2 className="truncate text-2xl font-bold text-foreground">{current.name}</h2>
              {next && <p className="text-sm text-muted-foreground">Buổi tiếp theo: {next.fullLabel}, {next.title}, {next.exercises.length} bài</p>}
              <ol aria-label="Lịch trong tuần" className="mt-2 flex flex-wrap gap-1">
                {week.map((d, i) => (
                  <li key={WEEK[i].shortLabel} className={cn('w-9 py-1 text-center text-xs font-semibold', isRest(d) ? 'bg-card text-muted-foreground' : 'bg-primary text-primary-foreground', i === today && 'ring-2 ring-foreground')}>
                    {d.shortLabel}<span className="sr-only">{isRest(d) ? ' nghỉ' : ' có tập'}</span>
                  </li>
                ))}
              </ol>
            </div>
            <ButtonLink href={`/ke-hoach-tap/cua-toi/${encodeURIComponent(current.id)}`}>Mở kế hoạch</ButtonLink>
          </section>
        )}
        {shown.length > 0 ? (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[repeat(auto-fill,minmax(420px,1fr))]">
            {visible.map(p => (
              <li key={p.id}>
                <Link href={`/ke-hoach-tap/${encodeURIComponent(p.id)}`} aria-label={p.title} className="block no-underline outline-offset-2 hover:opacity-90 focus-visible:outline-2 focus-visible:outline-ring">
                  <PlanCard title={p.title} caption={p.focus} days={templateDays(p.schedule)} image={coverOf(templateDays(p.schedule), byId)}
                    facts={[`${p.daysPerWeek} buổi/tuần`, p.level, isHome(p) ? 'không dụng cụ' : 'cần dụng cụ', `${p.durationWeeks} tuần`]}
                    badge={inUse.has(p.id) ? 'Đang dùng' : p.id === recommended ? 'Gợi ý' : p.isFeatured ? 'Nổi bật' : undefined} />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className="bg-muted p-8 text-center text-sm text-muted-foreground">
            <p>{filtering ? 'Không có kế hoạch nào khớp bộ lọc.' : 'Chưa có kế hoạch mẫu.'}</p>
            {filtering && <button type="button" onClick={clear} className="mt-3 cursor-pointer font-semibold text-primary-ink underline underline-offset-4">Xóa bộ lọc</button>}
          </div>
        )}
        {pages > 1 && (
          <nav aria-label="Trang kế hoạch" className="flex flex-wrap items-center justify-center gap-1 pt-1">
            <Button onClick={() => goTo(current_ - 1)} disabled={current_ === 1}>Trước</Button>
            {Array.from({ length: pages }, (_, i) => i + 1).filter(n => n === 1 || n === pages || Math.abs(n - current_) <= 2).map((n, i, list) => (
              <span key={n} className="contents">
                {i > 0 && n - list[i - 1] > 1 && <span className="px-1 text-muted-foreground">…</span>}
                <button type="button" aria-current={n === current_ ? 'page' : undefined} onClick={() => goTo(n)}
                  className={cn('size-10 cursor-pointer text-sm font-semibold tabular-nums', n === current_ ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground hover:text-primary-ink')}>{n}</button>
              </span>
            ))}
            <Button onClick={() => goTo(current_ + 1)} disabled={current_ === pages}>Sau</Button>
          </nav>
        )}
      </div>
    </div>
  );
}
