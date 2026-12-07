'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ArrowRight, CalendarDays, Dumbbell, Search, X } from 'lucide-react';
import { CONTENT_WIDTH } from './layout-width';
import { cn } from '../lib/utils';

type QuickLink = {
  href: string;
  label: string;
  keywords: string;
};

type ExerciseHit = {
  id: string;
  slug: string;
  nameVi: string;
  nameEn?: string;
  primaryMuscleIds?: string[];
  secondaryMuscleIds?: string[];
  equipmentIds?: string[];
  media?: { url: string; altText?: string }[];
};

type ProgramHit = {
  id: string;
  title: string;
  subtitle?: string;
  level?: string;
  daysPerWeek?: number;
  durationWeeks?: number;
  focus?: string;
  equipmentSummary?: string;
};

const QUICK_LINKS: QuickLink[] = [
  { href: '/bai-tap', label: 'Thư viện bài tập', keywords: 'bai tap thu vien gym dumbbell barbell' },
  { href: '/ban-do-co-the', label: 'Bản đồ cơ thể 3D', keywords: 'ban do co the 3d nhom co muscle map' },
  { href: '/ke-hoach-tap', label: 'Kế hoạch tập luyện', keywords: 'ke hoach chuong trinh lo trinh ppl upper lower' },
  { href: '/app/tap-ai', label: 'Phòng tập AI', keywords: 'phong tap ai camera video pose dem rep' },
  { href: '/cong-cu', label: 'Công cụ tính BMI · TDEE · 1RM', keywords: 'cong cu bmi tdee bmr 1rm mo co the' },
];

const ALL_PAGES: QuickLink[] = [
  ...QUICK_LINKS,
  { href: '/ket-qua-tap', label: 'Kết quả tập', keywords: 'ket qua nhat ky lich su buoi tap pr' },
  { href: '/app/lich', label: 'Lịch tập', keywords: 'lich tap tuan calendar nhac nho' },
  { href: '/app/tien-do', label: 'Tiến độ', keywords: 'tien do bieu do can nang thong ke' },
  { href: '/hoi-dap', label: 'Hỏi đáp trợ lý SmartGym', keywords: 'hoi dap chat ai tro ly tu van' },
];

const MUSCLE_KEYWORDS: Record<string, string> = {
  chest: 'nguc chest pec',
  upper_back: 'lung tren lung xo upper back back',
  lats: 'co xo xo lung lats back',
  lower_back: 'lung duoi lung lower back',
  shoulders: 'vai shoulder delts',
  traps: 'cau vai vai traps',
  biceps: 'tay truoc nhi dau tay biceps arm',
  triceps: 'tay sau tam dau tay triceps arm',
  forearms: 'cang tay co tay tay forearms',
  core: 'bung core abs eo',
  abs: 'bung core abs 6 mui',
  obliques: 'bung cheo lien suon bung obliques',
  quadriceps: 'dui truoc dui chan quads quadriceps leg',
  hamstrings: 'dui sau dui chan hamstrings leg',
  glutes: 'mong glutes mông',
  calves: 'bap chan chan calves leg',
};

const EQUIPMENT_KEYWORDS: Record<string, string> = {
  bodyweight: 'khong dung cu tu trong tai nha bodyweight',
  dumbbell: 'ta don dumbbell',
  barbell: 'ta don thanh don barbell',
  cable: 'cap may keo cap cable',
  machine: 'may tap may khoi machine',
  bench: 'ghe tap bench',
  pull_up_bar: 'xa don pull up bar',
  rack: 'gia do rack',
  resistance_band: 'day khang luc day dan hoi band resistance',
};

type SearchCatalog = { exercises: ExerciseHit[]; programs: ProgramHit[] };

let cachedCatalog: SearchCatalog | null = null;
let inflightCatalog: Promise<SearchCatalog> | null = null;

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();
}

async function loadCatalog(): Promise<SearchCatalog> {
  if (cachedCatalog) return cachedCatalog;
  if (!inflightCatalog) {
    inflightCatalog = Promise.all([
      fetch('/api/v1/exercises?pageSize=100', { credentials: 'same-origin' })
        .then(res => (res.ok ? res.json() : { items: [] }))
        .then(data => (Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : []))
        .catch(() => []),
      fetch('/api/v1/program-templates', { credentials: 'same-origin' })
        .then(res => (res.ok ? res.json() : { items: [] }))
        .then(data => (Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : []))
        .catch(() => []),
    ])
      .then(([exercises, programs]) => {
        cachedCatalog = { exercises, programs };
        return cachedCatalog;
      })
      .finally(() => {
        inflightCatalog = null;
      });
  }
  return inflightCatalog;
}

export function AppleHeaderSearch({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = React.useState('');
  const [catalog, setCatalog] = React.useState<SearchCatalog>(
    cachedCatalog ?? { exercises: [], programs: [] },
  );
  const [activeIndex, setActiveIndex] = React.useState(-1);

  React.useEffect(() => {
    onOpenChange(false);
  }, [pathname, onOpenChange]);

  React.useEffect(() => {
    if (open) {
      loadCatalog().then(setCatalog);
      const timer = window.setTimeout(() => {
        inputRef.current?.focus();
      }, 60);
      return () => window.clearTimeout(timer);
    } else {
      setActiveIndex(-1);
      const timer = window.setTimeout(() => setQuery(''), 250);
      return () => window.clearTimeout(timer);
    }
  }, [open]);

  React.useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        onOpenChange(false);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onOpenChange]);

  const normalizedQuery = normalizeText(query);

  const matchedExercises = React.useMemo(() => {
    if (!normalizedQuery) return [];
    const scored: { ex: ExerciseHit; score: number }[] = [];
    for (const ex of catalog.exercises) {
      const vi = normalizeText(ex.nameVi);
      const en = normalizeText(ex.nameEn ?? '');
      const muscles = [...(ex.primaryMuscleIds ?? []), ...(ex.secondaryMuscleIds ?? [])]
        .map(id => MUSCLE_KEYWORDS[id] ?? id)
        .join(' ');
      const equip = (ex.equipmentIds ?? []).map(id => EQUIPMENT_KEYWORDS[id] ?? id).join(' ');

      let score = 0;
      if (vi.includes(normalizedQuery) || en.includes(normalizedQuery)) score += 3;
      if (muscles.includes(normalizedQuery)) score += 2;
      if (equip.includes(normalizedQuery)) score += 1;
      if (score > 0) scored.push({ ex, score });
    }
    return scored
      .sort((a, b) => b.score - a.score)
      .slice(0, 6)
      .map(s => s.ex);
  }, [catalog.exercises, normalizedQuery]);

  const matchedPrograms = React.useMemo(() => {
    if (!normalizedQuery) return [];
    return catalog.programs
      .filter(p => {
        const hay = normalizeText(
          [p.title, p.subtitle, p.level, p.focus, p.equipmentSummary, p.id.replaceAll('_', ' ')]
            .filter(Boolean)
            .join(' '),
        );
        return hay.includes(normalizedQuery);
      })
      .slice(0, 4);
  }, [catalog.programs, normalizedQuery]);

  const matchedLinks = React.useMemo(() => {
    if (!normalizedQuery) return QUICK_LINKS;
    return ALL_PAGES.filter(
      item =>
        normalizeText(item.label).includes(normalizedQuery) ||
        item.keywords.includes(normalizedQuery),
    ).slice(0, 4);
  }, [normalizedQuery]);

  const navTargets = React.useMemo(() => {
    const list: { href: string }[] = [];
    if (normalizedQuery) {
      for (const ex of matchedExercises) list.push({ href: `/bai-tap/${ex.slug}` });
      for (const prog of matchedPrograms) list.push({ href: `/ke-hoach-tap/${prog.id}` });
      for (const link of matchedLinks) list.push({ href: link.href });
      list.push({ href: `/bai-tap?q=${encodeURIComponent(query.trim())}` });
    } else {
      for (const link of QUICK_LINKS) list.push({ href: link.href });
    }
    return list;
  }, [normalizedQuery, matchedExercises, matchedPrograms, matchedLinks, query]);

  React.useEffect(() => {
    setActiveIndex(-1);
  }, [query]);

  function navigateTo(href: string) {
    onOpenChange(false);
    router.push(href);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!navTargets.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex(prev => (prev + 1) % navTargets.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex(prev => (prev <= 0 ? navTargets.length - 1 : prev - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (activeIndex >= 0 && navTargets[activeIndex]) {
        navigateTo(navTargets[activeIndex].href);
      } else {
        const q = query.trim().slice(0, 100);
        navigateTo(q ? `/bai-tap?q=${encodeURIComponent(q)}` : '/bai-tap');
      }
    }
  }

  let runningIndex = -1;

  return (
    <>
      {/* Full-screen Frosted Backdrop below Header */}
      <div
        aria-hidden="true"
        onClick={() => onOpenChange(false)}
        className={cn(
          'fixed inset-x-0 top-[52px] bottom-0 z-40 bg-black/15 backdrop-blur-[2px] transition-opacity duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] dark:bg-black/40',
          open ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0',
        )}
      />

      {/* Unified Compact Search Dropdown Panel */}
      <div
        role="dialog"
        aria-label="Tìm kiếm trên SmartGym"
        aria-modal="true"
        aria-hidden={!open}
        className={cn(
          'absolute inset-x-0 top-[52px] z-50 grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]',
          open ? 'pointer-events-auto grid-rows-[1fr] opacity-100' : 'pointer-events-none grid-rows-[0fr] opacity-0',
        )}
      >
        <div className="overflow-hidden border-b border-border/70 bg-card/82 shadow-[0_14px_32px_-10px_rgba(0,0,0,0.14)] backdrop-blur-xl dark:border-white/[0.08] dark:bg-[#141416]/85 dark:shadow-[0_18px_40px_-10px_rgba(0,0,0,0.6)]">
          <div
            className={cn(
              CONTENT_WIDTH,
              'py-4 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]',
              open ? 'translate-y-0' : '-translate-y-2',
            )}
          >
            {/* Compact Search Input */}
            <div className="flex items-center gap-3 border-b border-black/[0.06] pb-3 dark:border-white/[0.08]">
              <Search size={18} className="shrink-0 text-muted-foreground" aria-hidden="true" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={e => setQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Tìm bài tập, nhóm cơ, dụng cụ hoặc chương trình tập..."
                maxLength={100}
                tabIndex={open ? 0 : -1}
                className="w-full bg-transparent text-base font-medium tracking-tight text-foreground placeholder:font-normal placeholder:text-muted-foreground/60 focus:outline-none sm:text-lg"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    inputRef.current?.focus();
                  }}
                  aria-label="Xóa từ khóa"
                  className="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full bg-muted text-muted-foreground transition-colors hover:text-foreground"
                >
                  <X size={14} />
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                aria-label="Đóng tìm kiếm"
                className="hidden shrink-0 cursor-pointer rounded-md border border-border bg-muted/60 px-2 py-0.5 font-mono text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground sm:inline-flex"
              >
                ESC
              </button>
            </div>

            {/* Results / Quick Links */}
            <div className="mt-3.5 max-h-[60dvh] overflow-y-auto pr-1">
              {!normalizedQuery ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="mr-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Nhanh
                  </span>
                  {QUICK_LINKS.map((item) => {
                    runningIndex += 1;
                    const isSelected = activeIndex === runningIndex;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        tabIndex={open ? 0 : -1}
                        onClick={() => onOpenChange(false)}
                        className={cn(
                          'group inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[13px] font-medium no-underline transition-colors',
                          isSelected
                            ? 'bg-primary/15 text-foreground ring-1 ring-primary/40'
                            : 'bg-black/[0.03] text-foreground/80 hover:bg-black/[0.06] hover:text-foreground dark:bg-white/[0.04] dark:hover:bg-white/[0.08]',
                        )}
                      >
                        <span>{item.label}</span>
                        <ArrowRight
                          size={12}
                          aria-hidden="true"
                          className="shrink-0 text-muted-foreground/70 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-foreground"
                        />
                      </Link>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-5">
                  {matchedExercises.length > 0 && (
                    <div>
                      <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Bài tập gợi ý
                      </p>
                      <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                        {matchedExercises.map(ex => {
                          runningIndex += 1;
                          const isSelected = activeIndex === runningIndex;
                          const thumb = ex.media?.[0]?.url;
                          return (
                            <li key={ex.id}>
                              <Link
                                href={`/bai-tap/${ex.slug}`}
                                tabIndex={open ? 0 : -1}
                                onClick={() => onOpenChange(false)}
                                className={cn(
                                  'group flex items-center gap-3 rounded-xl px-3 py-2 no-underline transition-colors',
                                  isSelected
                                    ? 'bg-muted text-foreground'
                                    : 'text-foreground hover:bg-muted/70',
                                )}
                              >
                                <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border/70 bg-background">
                                  {thumb ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                      src={thumb}
                                      alt={ex.nameVi}
                                      className="h-full w-full object-contain p-0.5"
                                    />
                                  ) : (
                                    <Dumbbell size={16} className="text-muted-foreground" aria-hidden="true" />
                                  )}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="truncate text-sm font-semibold text-foreground">
                                    {ex.nameVi}
                                  </div>
                                  {ex.nameEn && (
                                    <div className="truncate text-xs text-muted-foreground">
                                      {ex.nameEn}
                                    </div>
                                  )}
                                </div>
                                <ArrowRight
                                  size={14}
                                  aria-hidden="true"
                                  className="shrink-0 text-muted-foreground opacity-0 transition-all group-hover:translate-x-0.5 group-hover:opacity-100"
                                />
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}

                  {matchedPrograms.length > 0 && (
                    <div>
                      <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Chương trình tập mẫu
                      </p>
                      <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                        {matchedPrograms.map(prog => {
                          runningIndex += 1;
                          const isSelected = activeIndex === runningIndex;
                          return (
                            <li key={prog.id}>
                              <Link
                                href={`/ke-hoach-tap/${prog.id}`}
                                tabIndex={open ? 0 : -1}
                                onClick={() => onOpenChange(false)}
                                className={cn(
                                  'group flex items-center gap-3 rounded-xl px-3 py-2.5 no-underline transition-colors',
                                  isSelected
                                    ? 'bg-muted text-foreground'
                                    : 'text-foreground hover:bg-muted/70',
                                )}
                              >
                                <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#fcc100]/15 text-amber-600 dark:text-[#fcc100]">
                                  <CalendarDays size={16} aria-hidden="true" />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="truncate text-sm font-semibold text-foreground">
                                    {prog.title}
                                  </div>
                                  <div className="truncate text-xs text-muted-foreground">
                                    {[prog.level, prog.daysPerWeek ? `${prog.daysPerWeek} buổi/tuần` : '', prog.focus]
                                      .filter(Boolean)
                                      .join(' · ')}
                                  </div>
                                </div>
                                <ArrowRight
                                  size={14}
                                  aria-hidden="true"
                                  className="shrink-0 text-muted-foreground opacity-0 transition-all group-hover:translate-x-0.5 group-hover:opacity-100"
                                />
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}

                  {matchedLinks.length > 0 && (
                    <div>
                      <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Tính năng &amp; Trang
                      </p>
                      <ul className="space-y-0.5">
                        {matchedLinks.map(item => {
                          runningIndex += 1;
                          const isSelected = activeIndex === runningIndex;
                          return (
                            <li key={item.href}>
                              <Link
                                href={item.href}
                                tabIndex={open ? 0 : -1}
                                onClick={() => onOpenChange(false)}
                                className={cn(
                                  'group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium no-underline transition-colors',
                                  isSelected
                                    ? 'bg-muted text-foreground'
                                    : 'text-foreground/85 hover:bg-muted/70 hover:text-foreground',
                                )}
                              >
                                <ArrowRight
                                  size={14}
                                  aria-hidden="true"
                                  className="shrink-0 text-muted-foreground transition-transform duration-200 group-hover:translate-x-1 group-hover:text-foreground"
                                />
                                <span>{item.label}</span>
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}

                  {/* Full Search CTA */}
                  {(() => {
                    runningIndex += 1;
                    const isSelected = activeIndex === runningIndex;
                    return (
                      <div className="border-t border-border/60 pt-3">
                        <Link
                          href={`/bai-tap?q=${encodeURIComponent(query.trim())}`}
                          tabIndex={open ? 0 : -1}
                          onClick={() => onOpenChange(false)}
                          className={cn(
                            'group flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-semibold no-underline transition-colors',
                            isSelected
                              ? 'bg-[#fcc100]/15 text-foreground'
                              : 'text-foreground hover:bg-muted/70',
                          )}
                        >
                          <span>
                            Tìm tất cả bài tập cho <span className="text-amber-600 dark:text-[#fcc100]">“{query.trim()}”</span>
                          </span>
                          <ArrowRight
                            size={15}
                            aria-hidden="true"
                            className="shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-foreground"
                          />
                        </Link>
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
