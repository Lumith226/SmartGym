'use client';

import * as React from 'react';
import { Search, X } from 'lucide-react';
import type { ExerciseCard } from '../../app/catalog';
import { cn } from '../../lib/utils';
import { PlannerHeader } from './planner-header';
import { ProgramCard } from './program-card';
import { programsApi } from './programs-api';
import { coverOf, templateDays, type ProgramCategoryDto, type ProgramTemplateDto } from './schedule-utils';
import { useTrainingHistory } from './use-training-history';
import { FIELD, PAGE, SectionHeading } from './ui';

const FILTERS = [['all', 'Tất cả'], ['featured', 'Nổi bật'], ['beginner', 'Người mới'], ['home', 'Tại nhà'], ['muscle', 'Tăng cơ'], ['three', '≤ 3 buổi/tuần']] as const;
type Filter = (typeof FILTERS)[number][0];
/** Lower case without Vietnamese marks, so "nguc" finds "Ngực". */
const fold = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
const isHome = (p: ProgramTemplateDto) => /nhà|bodyweight|không cần/i.test(`${p.title} ${p.equipmentSummary ?? ''}`);
const GRID = 'grid gap-2.5 lg:grid-cols-2';
const SPOTLIGHT_GRID = 'grid gap-3 md:grid-cols-3';

/** /ke-hoach-tap: Catalog templates grouped by category. */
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
  React.useEffect(() => {
    void programsApi.list('ACTIVE').then(res => {
      if (res.ok) setInUse(new Set((res.data?.items ?? []).filter(p => p.schedule && p.sourceTemplateId).map(p => p.sourceTemplateId!)));
    });
  }, []);
  const [query, setQuery] = React.useState('');
  const [filter, setFilter] = React.useState<Filter>('all');

  const recommended = goal ? (templates.find(t => t.recommendedTier === goal.recommendedTemplateId) ?? templates.find(t => t.id === goal.recommendedTemplateId))?.id : undefined;
  const covers = React.useMemo(() => new Map(templates.map(t => [t.id, coverOf(templateDays(t.schedule), byId, t.coverImageUrl)])), [templates, byId]);
  const browsing = !query.trim() && filter === 'all';
  // Search covers the template's text, its exercises and their muscle groups, as the placeholder says.
  const haystack = React.useMemo(() => new Map(templates.map(p => {
    const exercises = templateDays(p.schedule).flatMap(d => d.exercises.map(e => byId.get(e.exerciseId)));
    const words = exercises.flatMap(e => e ? [e.nameVi, ...(e.primaryMuscleIds ?? []).map(m => muscleLabels[m] ?? ''), ...(e.secondaryMuscleIds ?? []).map(m => muscleLabels[m] ?? '')] : []);
    return [p.id, fold(`${p.title} ${p.subtitle} ${p.level} ${p.focus} ${p.equipmentSummary ?? ''} ${isHome(p) ? 'tại nhà' : ''} ${words.join(' ')}`)];
  })), [templates, byId, muscleLabels]);
  const shown = templates.filter(p => {
    const q = fold(query.trim());
    if (q && !q.split(/\s+/).every(word => haystack.get(p.id)?.includes(word))) return false;
    if (filter === 'featured') return Boolean(p.isFeatured || p.id === recommended);
    if (filter === 'beginner') return /mới|beginner|mọi cấp/i.test(p.level);
    if (filter === 'home') return isHome(p);
    if (filter === 'three') return p.daysPerWeek <= 3;
    if (filter === 'muscle') return /cơ|sức mạnh|phì đại|upper|push/i.test(`${p.title} ${p.focus}`);
    return true;
  });
  const featured = browsing ? templates.filter(p => p.isFeatured || p.id === recommended).sort((a, b) => Number(b.id === recommended) - Number(a.id === recommended)).slice(0, 3) : [];

  // When browsing, group by spotlight + categories; when searching/filtering, show a clean flat grid.
  const sections: { id: string; title: string; desc?: string; items: ProgramTemplateDto[] }[] = [];
  if (browsing) {
    const placed = new Set(featured.map(p => p.id));
    for (const cat of categories.filter(c => c.isActive)) {
      const items = shown.filter(p => !placed.has(p.id) && (p.categoryIds ?? []).includes(cat.id));
      items.forEach(p => placed.add(p.id));
      if (items.length) sections.push({ id: cat.id, title: cat.nameVi, desc: cat.descriptionVi, items });
    }
    const rest = shown.filter(p => !placed.has(p.id));
    if (rest.length) sections.push({ id: 'other', title: sections.length ? 'Lộ trình khác' : 'Lộ trình', items: rest });
  } else if (shown.length) {
    sections.push({ id: 'results', title: 'Kết quả', items: shown });
  }

  const card = (p: ProgramTemplateDto, spotlight = false) => (
    <ProgramCard
      key={p.id}
      href={`/ke-hoach-tap/${encodeURIComponent(p.id)}`}
      title={p.title}
      cover={covers.get(p.id)}
      compact={!spotlight}
      highlight={spotlight && p.id === recommended}
      badges={[
        ...(inUse.has(p.id) ? [{ label: 'Đang dùng', tone: 'success' as const }] : []),
        { label: p.level },
        ...(p.id === recommended ? [{ label: 'Gợi ý', tone: 'accent' as const }] : []),
      ]}
      meta={`${p.daysPerWeek} buổi/tuần · ${p.durationWeeks} tuần`}
      detail={p.equipmentSummary || 'Phòng gym'}
    />
  );

  return (
    <div className="w-full pb-20">
      <PlannerHeader active="library">
        <div className="mt-4 flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative max-w-md flex-1">
            <Search size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground" />
            <input type="search" value={query} onChange={e => setQuery(e.target.value)} aria-label="Tìm lộ trình" placeholder="Tìm tên lộ trình, nhóm cơ, tại nhà..." className={cn(FIELD, 'pl-9', query && 'pr-9')} />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Xóa từ khóa"
                className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer rounded p-1 text-muted-foreground hover:text-foreground"
              >
                <X size={14} aria-hidden="true" />
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {FILTERS.map(([key, label]) => (
              <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}
                className={cn('h-8 cursor-pointer rounded-[4px] border px-3 text-xs font-semibold transition-colors',
                  filter === key ? 'border-[#fcc100] bg-[#fcc100] text-black' : 'border-border bg-card text-muted-foreground hover:text-foreground')}>
                {label}
              </button>
            ))}
          </div>
          <span role="status" className="text-xs font-medium tabular-nums text-muted-foreground lg:ml-auto">
            {shown.length} lộ trình
          </span>
        </div>
      </PlannerHeader>

      <div className={`${PAGE} space-y-8 pt-6`}>
        {featured.length > 0 && (
          <section aria-label="Đề xuất và nổi bật" className="space-y-3.5">
            <SectionHeading title="Nổi bật" count={featured.length} />
            <div className={SPOTLIGHT_GRID}>{featured.map(p => card(p, true))}</div>
          </section>
        )}
        {sections.map(sec => (
          <section key={sec.id} aria-label={sec.title} className="space-y-3.5">
            <SectionHeading title={sec.title} count={sec.items.length} description={sec.desc} />
            <div className={GRID}>{sec.items.map(p => card(p))}</div>
          </section>
        ))}
        {!featured.length && !sections.length && (
          <div className="rounded-lg border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
            <p role="status">{query.trim() ? <>Không tìm thấy lộ trình nào khớp với &ldquo;{query.trim()}&rdquo;.</> : browsing ? 'Chưa có lộ trình mẫu.' : 'Chưa có lộ trình nào trong nhóm này.'}</p>
            {!browsing && <button type="button" onClick={() => { setQuery(''); setFilter('all'); }} className="mt-3 inline-flex items-center gap-1.5 font-semibold text-foreground underline underline-offset-4"><X size={14} aria-hidden="true" /> Xóa bộ lọc</button>}
          </div>
        )}
      </div>
    </div>
  );
}
