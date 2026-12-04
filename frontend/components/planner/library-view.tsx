'use client';

import * as React from 'react';
import { ListChecks, Plus, Search, X } from 'lucide-react';
import type { ExerciseCard } from '../../app/catalog';
import { cn } from '../../lib/utils';
import { ProgramCard } from './program-card';
import { coverOf, templateDays, type ProgramCategoryDto, type ProgramTemplateDto } from './schedule-utils';
import { useTrainingHistory } from './use-training-history';
import { ButtonLink, FIELD, PAGE, SectionHeading } from './ui';

const FILTERS = [['all', 'Tất cả'], ['featured', 'Nổi bật'], ['beginner', 'Người mới'], ['home', 'Tại nhà'], ['muscle', 'Tăng cơ'], ['three', 'Tối đa 3 buổi/tuần']] as const;
type Filter = (typeof FILTERS)[number][0];
const GRID = 'grid gap-2 xl:grid-cols-2';

/** /ke-hoach-tap: Catalog templates grouped by category. */
export function LibraryView({ templates, categories, catalogExercises }: {
  templates: ProgramTemplateDto[];
  categories: ProgramCategoryDto[];
  catalogExercises: ExerciseCard[];
}) {
  const byId = React.useMemo(() => new Map(catalogExercises.map(e => [e.id, e])), [catalogExercises]);
  const { goal } = useTrainingHistory();
  const [query, setQuery] = React.useState('');
  const [filter, setFilter] = React.useState<Filter>('all');

  const recommended = goal ? (templates.find(t => t.recommendedTier === goal.recommendedTemplateId) ?? templates.find(t => t.id === goal.recommendedTemplateId))?.id : undefined;
  const covers = React.useMemo(() => new Map(templates.map(t => [t.id, coverOf(templateDays(t.schedule), byId, t.coverImageUrl)])), [templates, byId]);
  const browsing = !query.trim() && filter === 'all';
  const shown = templates.filter(p => {
    const q = query.trim().toLowerCase();
    if (q && !`${p.title} ${p.subtitle} ${p.level} ${p.focus} ${p.equipmentSummary ?? ''}`.toLowerCase().includes(q)) return false;
    if (filter === 'featured') return Boolean(p.isFeatured || p.id === recommended);
    if (filter === 'beginner') return /mới|beginner|mọi cấp/i.test(p.level);
    if (filter === 'home') return /nhà|bodyweight|không cần/i.test(`${p.title} ${p.equipmentSummary ?? ''}`);
    if (filter === 'three') return p.daysPerWeek <= 3;
    if (filter === 'muscle') return /cơ|sức mạnh|phì đại|upper|push/i.test(`${p.title} ${p.focus}`);
    return true;
  });
  const featured = browsing ? templates.filter(p => p.isFeatured || p.id === recommended).sort((a, b) => Number(b.id === recommended) - Number(a.id === recommended)).slice(0, 3) : [];

  // Each template shows once: in the spotlight, else in its first category, else under "Khác".
  const sections: { id: string; title: string; desc?: string; items: ProgramTemplateDto[] }[] = [];
  const placed = new Set(featured.map(p => p.id));
  for (const cat of categories.filter(c => c.isActive)) {
    const items = shown.filter(p => !placed.has(p.id) && (p.categoryIds ?? []).includes(cat.id));
    items.forEach(p => placed.add(p.id));
    if (items.length) sections.push({ id: cat.id, title: cat.nameVi, desc: cat.descriptionVi, items });
  }
  const rest = shown.filter(p => !placed.has(p.id));
  if (rest.length) sections.push({ id: 'other', title: sections.length ? 'Lộ trình khác' : browsing ? 'Lộ trình' : 'Kết quả', items: rest });

  const card = (p: ProgramTemplateDto) => (
    <ProgramCard key={p.id} href={`/ke-hoach-tap/${encodeURIComponent(p.id)}`} title={p.title} subtitle={p.subtitle} cover={covers.get(p.id)}
      compact badges={[{ label: p.level }, ...(p.id === recommended ? [{ label: 'Đề xuất cho bạn', tone: 'accent' as const }] : [])]}
      meta={`${p.daysPerWeek} buổi/tuần · ${p.durationWeeks} tuần`} detail={p.equipmentSummary || 'Phòng gym'} />
  );

  return (
    <div className="w-full pb-20">
      <header className={`${PAGE} pt-6 sm:pt-8`}>
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5">
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">Lộ trình tập mẫu</h1>
          <div className="flex flex-wrap items-center gap-2">
            <ButtonLink href="/ke-hoach-tap/cua-toi"><ListChecks size={15} /> Kế hoạch của tôi</ButtonLink>
            <ButtonLink variant="primary" href="/ke-hoach-tap/tu-tao"><Plus size={15} /> Tự tạo kế hoạch</ButtonLink>
          </div>
        </div>
        <div className="mt-4 flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative max-w-md flex-1">
            <Search size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground" />
            <input type="search" value={query} onChange={e => setQuery(e.target.value)} aria-label="Tìm lộ trình" placeholder="Tìm tên lộ trình, nhóm cơ, tại nhà..." className={cn(FIELD, 'pl-9')} />
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {FILTERS.map(([key, label]) => (
              <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}
                className={cn('h-8 cursor-pointer rounded-md border px-3 text-xs font-semibold transition-colors',
                  filter === key ? 'border-[#fcc100] bg-[#fcc100] text-black' : 'border-border bg-card text-muted-foreground hover:text-foreground')}>
                {label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <div className={`${PAGE} space-y-7 pt-6`}>
        <p role="status" className="text-sm text-muted-foreground">{shown.length} lộ trình</p>
        {featured.length > 0 && (
          <section aria-label="Đề xuất và nổi bật" className="space-y-4">
            <SectionHeading title="Lộ trình nổi bật" />
            <div className={GRID}>{featured.map(p => card(p))}</div>
          </section>
        )}
        {sections.map(sec => (
          <section key={sec.id} aria-label={sec.title} className="space-y-4">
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
