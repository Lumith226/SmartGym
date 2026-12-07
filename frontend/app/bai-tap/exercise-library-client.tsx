'use client';

import * as React from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Activity,
  ArrowRight,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Filter,
  Grid,
  List,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { type CatalogFacets, type ExerciseCard, type TaxonomyItem } from '../catalog';
import { ExerciseBlueprintArt } from '../../components/exercise-blueprint-art';
import { cn } from '../../lib/utils';
import { Button } from '../../components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../components/ui/select';
import { DIFFICULTY_LEVELS, WORKOUT_TYPES } from './exercise-library-constants';

const ExerciseFilterDrawer = dynamic(
  () => import('./exercise-filter-drawer').then(m => m.ExerciseFilterDrawer),
  { ssr: false },
);

const ExercisePreviewModal = dynamic(
  () => import('./exercise-preview-modal').then(m => m.ExercisePreviewModal),
  { ssr: false },
);

interface Props {
  results?: { items: ExerciseCard[]; totalCount: number; totalPages: number; page: number; pageSize: number };
  muscleGroups: TaxonomyItem[];
  equipmentList: TaxonomyItem[];
  facets?: CatalogFacets;
  totalCount: number;
  poseLinks: Record<string, string>;
}

export function ExerciseLibraryClient({
  results,
  muscleGroups,
  equipmentList,
  facets,
  totalCount,
  poseLinks,
}: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const activeMuscle = searchParams.get('muscleGroupId') ?? 'all';
  const urlQuery = searchParams.get('q') ?? '';
  const [searchQuery, setSearchQuery] = React.useState(urlQuery);
  const searchTimer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const composing = React.useRef(false);
  const submittedQuery = React.useRef<string | undefined>(undefined);
  const sortBy = searchParams.get('sort') ?? '';
  const [viewMode, setViewMode] = React.useState<'grid' | 'list'>('grid');
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [pending, startTransition] = React.useTransition();

  React.useEffect(() => {
    if (submittedQuery.current === urlQuery) {
      submittedQuery.current = undefined;
      return;
    }
    clearTimeout(searchTimer.current);
    setSearchQuery(urlQuery);
  }, [urlQuery]);
  React.useEffect(() => () => clearTimeout(searchTimer.current), []);

  function navigate(changes: Record<string, string>, query = searchQuery) {
    clearTimeout(searchTimer.current);
    const next = new URLSearchParams(searchParams);
    next.delete('cursor');
    next.delete('page');
    const q = query.trim();
    for (const [key, value] of Object.entries({ q, ...changes })) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    if (next.toString() === searchParams.toString()) return;
    submittedQuery.current = q === urlQuery ? undefined : q;
    startTransition(() => router.replace('/bai-tap' + (next.size ? '?' + next : ''), { scroll: false }));
  }

  const [previewExercise, setPreviewExercise] = React.useState<ExerciseCard | null>(null);
  const [openFilterMenu, setOpenFilterMenu] = React.useState<'muscle' | 'type' | 'difficulty' | 'equipment' | null>(null);
  const filterBarRef = React.useRef<HTMLDivElement>(null);
  const previewPoseId = previewExercise && Object.hasOwn(poseLinks, previewExercise.id) ? poseLinks[previewExercise.id] : undefined;

  // Lắng nghe phím Escape và click ngoài để đóng Modal / Drawer / Dropdown lọc
  React.useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setPreviewExercise(null);
        setDrawerOpen(false);
        setOpenFilterMenu(null);
      }
    }
    function handleClickOutside(e: MouseEvent) {
      if (filterBarRef.current && !filterBarRef.current.contains(e.target as Node)) {
        setOpenFilterMenu(null);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // ─── HỖ TRỢ KÉO THẢ CHUỘT (DRAG-TO-SCROLL) & CUỘN BẰNG CON LĂN CHO DẢI PILLS ───
  const pillsContainerRef = React.useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = React.useState(false);
  const [canScrollRight, setCanScrollRight] = React.useState(false);
  const isDraggingPillsRef = React.useRef(false);
  const startXPillsRef = React.useRef(0);
  const scrollLeftPillsRef = React.useRef(0);
  const hasMovedPillsRef = React.useRef(false);

  const checkPillsScroll = React.useCallback(() => {
    const el = pillsContainerRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 2);
    setCanScrollRight(el.scrollLeft < el.scrollWidth - el.clientWidth - 2);
  }, []);

  React.useEffect(() => {
    const el = pillsContainerRef.current;
    if (!el) return;
    checkPillsScroll();
    el.addEventListener('scroll', checkPillsScroll, { passive: true });
    window.addEventListener('resize', checkPillsScroll);
    return () => {
      el.removeEventListener('scroll', checkPillsScroll);
      window.removeEventListener('resize', checkPillsScroll);
    };
  }, [checkPillsScroll]);

  // Cuộn bằng con lăn chuột (Mouse Wheel -> Horizontal Scroll)
  const handlePillsWheel = (e: React.WheelEvent) => {
    const el = pillsContainerRef.current;
    if (!el) return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      el.scrollLeft += e.deltaY;
    }
  };

  // Bắt đầu kéo chuột
  const handlePillsMouseDown = (e: React.MouseEvent) => {
    const el = pillsContainerRef.current;
    if (!el) return;
    isDraggingPillsRef.current = true;
    hasMovedPillsRef.current = false;
    startXPillsRef.current = e.pageX - el.offsetLeft;
    scrollLeftPillsRef.current = el.scrollLeft;
  };

  // Di chuyển chuột khi đang kéo
  const handlePillsMouseMove = (e: React.MouseEvent) => {
    if (!isDraggingPillsRef.current) return;
    const el = pillsContainerRef.current;
    if (!el) return;
    const x = e.pageX - el.offsetLeft;
    const walk = (x - startXPillsRef.current) * 1.4;
    if (Math.abs(walk) > 4) {
      hasMovedPillsRef.current = true;
    }
    el.scrollLeft = scrollLeftPillsRef.current - walk;
  };

  // Thả chuột
  const handlePillsMouseUp = () => {
    isDraggingPillsRef.current = false;
  };

  // Cuộn bằng nút mũi tên
  const scrollPills = (offset: number) => {
    pillsContainerRef.current?.scrollBy({ left: offset, behavior: 'smooth' });
  };

  const listParam = (name: string, legacy: string) =>
    (searchParams.get(name) ?? searchParams.get(legacy) ?? '').split(',').filter(Boolean);
  const selectedTypes = listParam('workoutTypes', 'workoutType');
  const selectedEquipment = listParam('equipmentIds', 'equipmentId');
  const selectedDifficulties = listParam('difficulties', 'difficulty').map(Number);

  function toggleFilter<T extends string | number>(key: string, legacy: string, selected: T[], value: T) {
    const values = selected.includes(value) ? selected.filter(item => item !== value) : [...selected, value];
    navigate({ [key]: values.join(','), [legacy]: '' });
  }

  // Bản đồ tên nhóm cơ và dụng cụ để hiển thị nhãn thân thiện
  const muscleMap = React.useMemo(() => {
    const map = new Map<string, string>();
    muscleGroups.forEach(g => map.set(g.id, g.labelVi));
    return map;
  }, [muscleGroups]);

  const equipmentMap = React.useMemo(() => {
    const map = new Map<string, string>();
    equipmentList.forEach(e => map.set(e.id, e.labelVi));
    return map;
  }, [equipmentList]);

  // Danh sách Quick Muscle Pills tạo động từ Taxonomy thật
  const quickMusclePills = React.useMemo(() => {
    const allPill = {
      id: 'all',
      label: 'Tất cả',
      count: facets?.muscleGroupsTotal ?? facets?.total ?? totalCount,
    };

    const groupPills = muscleGroups.map(g => ({
      id: g.id,
      label: g.labelVi,
      count: facets?.muscleGroups?.[g.id] ?? 0,
    }));

    return [allPill, ...groupPills];
  }, [muscleGroups, facets, totalCount]);

  const PAGE_SIZE = results?.pageSize ?? 9;
  const totalFilteredCount = results?.totalCount ?? 0;
  const totalPages = results?.totalPages ?? 1;
  const currentPage = results?.page ?? 1;
  const paginatedExercises = results?.items ?? [];

  function resetAllFilters() {
    clearTimeout(searchTimer.current);
    setSearchQuery('');
    submittedQuery.current = urlQuery ? '' : undefined;
    startTransition(() => router.replace('/bai-tap', { scroll: false }));
  }

  const currentPillObj = quickMusclePills.find(p => p.id === activeMuscle);
  const activeFilterCount =
    (activeMuscle !== 'all' ? 1 : 0) +
    selectedDifficulties.length +
    selectedTypes.length +
    selectedEquipment.length +
    (urlQuery ? 1 : 0);

  return (
    <div className="flex w-full flex-1 flex-col px-4 py-6 sm:px-6 lg:px-10">
      {/* ─── 1. COMPACT SINGLE-ROW CATALOG HEADER (NIKE GRID STYLE) ─── */}
      <div className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-baseline gap-2.5">
          <h1 className="text-[32px] font-bold leading-[1.08] tracking-[-0.8px] text-foreground">
            Thư viện bài tập
          </h1>
          <span className="tabular-nums text-sm text-muted-foreground">({totalFilteredCount})</span>

          {activeMuscle !== 'all' && (
            <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-foreground">
              {currentPillObj?.label}
              <button
                type="button"
                onClick={() => navigate({ muscleGroupId: '' })}
                className="cursor-pointer text-muted-foreground hover:text-foreground"
                aria-label="Xóa bộ lọc nhóm cơ"
              >
                <X size={12} />
              </button>
            </span>
          )}
          {urlQuery && (
            <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-foreground">
              “{urlQuery}”
              <button
                type="button"
                onClick={() => { setSearchQuery(''); navigate({}, ''); }}
                className="cursor-pointer text-muted-foreground hover:text-foreground"
                aria-label="Xóa từ khóa"
              >
                <X size={12} />
              </button>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Lọc nhanh trong danh sách */}
          <div className="relative w-full sm:w-56">
            <Search
              size={14}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Lọc tên bài tập"
              maxLength={100}
              value={searchQuery}
              onChange={event => {
                const value = event.target.value;
                setSearchQuery(value);
                clearTimeout(searchTimer.current);
                if (!composing.current) searchTimer.current = setTimeout(() => navigate({}, value), 300);
              }}
              onCompositionStart={() => { composing.current = true; clearTimeout(searchTimer.current); }}
              onCompositionEnd={event => {
                composing.current = false;
                const value = event.currentTarget.value;
                clearTimeout(searchTimer.current);
                searchTimer.current = setTimeout(() => navigate({}, value), 300);
              }}
              onKeyDown={event => {
                if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  clearTimeout(searchTimer.current);
                  navigate({});
                }
              }}
              placeholder="Lọc theo tên bài..."
              className="h-9 w-full rounded-[4px] border border-border bg-input pl-8 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus:border-[#fcc100] focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[4px] border border-border bg-card px-3 text-xs font-medium text-foreground transition-colors hover:border-foreground/40 lg:hidden"
          >
            <SlidersHorizontal size={13} aria-hidden="true" />
            <span>Bộ lọc</span>
            {activeFilterCount > 0 && (
              <span className="rounded-[4px] bg-[#fcc100] px-1.5 tabular-nums text-[10px] font-bold text-black">
                {activeFilterCount}
              </span>
            )}
          </button>

          <Select
            value={sortBy || 'default'}
            onValueChange={val => navigate({ sort: val === 'default' ? '' : val })}
            disabled={pending}
          >
            <SelectTrigger
              aria-label="Sắp xếp bài tập"
              className="h-9 w-40 rounded-[4px] border border-border bg-card px-3 text-xs font-medium text-foreground shadow-none"
            >
              <SelectValue placeholder="Sắp xếp" />
            </SelectTrigger>
            <SelectContent className="w-44">
              <SelectItem value="default">Mặc định</SelectItem>
              <SelectItem value="diff-asc">Độ khó tăng dần</SelectItem>
              <SelectItem value="diff-desc">Độ khó giảm dần</SelectItem>
              <SelectItem value="name">Tên A–Z</SelectItem>
            </SelectContent>
          </Select>

          <div className="flex items-center rounded-[4px] border border-border bg-muted/50 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={cn(
                'flex h-9 w-9 sm:h-7 sm:w-7 cursor-pointer items-center justify-center rounded-[3px] transition-colors',
                viewMode === 'grid'
                  ? 'bg-[#fcc100] text-black'
                  : 'text-muted-foreground hover:text-foreground',
              )}
              aria-label="Xem dạng lưới"
              aria-pressed={viewMode === 'grid'}
            >
              <Grid size={13} />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={cn(
                'flex h-9 w-9 sm:h-7 sm:w-7 cursor-pointer items-center justify-center rounded-[3px] transition-colors',
                viewMode === 'list'
                  ? 'bg-[#fcc100] text-black'
                  : 'text-muted-foreground hover:text-foreground',
              )}
              aria-label="Xem dạng danh sách"
              aria-pressed={viewMode === 'list'}
            >
              <List size={13} />
            </button>
          </div>
        </div>
      </div>

      {/* ─── 2. CLEAN 1-ROW FILTER DROPDOWN BAR (AIRBNB / LINEAR / NIKE STYLE) ─── */}
      <div
        ref={filterBarRef}
        className="relative z-30 flex flex-wrap items-center justify-between gap-3 border-b border-border py-3.5"
      >
        <div className="hidden flex-wrap items-center gap-2 lg:flex">
          {/* Dropdown 1: Nhóm cơ */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenFilterMenu(v => (v === 'muscle' ? null : 'muscle'))}
              aria-expanded={openFilterMenu === 'muscle'}
              className={cn(
                'inline-flex h-9 cursor-pointer items-center gap-2 rounded-[4px] border px-3.5 text-sm font-medium transition-colors',
                activeMuscle !== 'all'
                  ? 'border-[#fcc100] bg-[#fcc100]/15 text-foreground'
                  : 'border-border bg-card text-foreground hover:border-foreground/35',
              )}
            >
              <span>Nhóm cơ{activeMuscle !== 'all' && currentPillObj ? `: ${currentPillObj.label}` : ''}</span>
              <ChevronDown
                size={14}
                className={cn('text-muted-foreground transition-transform duration-200', openFilterMenu === 'muscle' && 'rotate-180')}
                aria-hidden="true"
              />
            </button>
            {openFilterMenu === 'muscle' && (
              <div className="absolute left-0 top-11 z-40 w-[min(380px,calc(100vw-3rem))] rounded-[8px] border border-border bg-popover p-3 shadow-xl">
                <div className="mb-2 flex items-center justify-between px-1">
                  <span className="tabular-nums text-[11px] font-semibold text-muted-foreground">
                    Chọn nhóm cơ
                  </span>
                  {activeMuscle !== 'all' && (
                    <button
                      type="button"
                      onClick={() => { navigate({ muscleGroupId: '' }); setOpenFilterMenu(null); }}
                      className="cursor-pointer text-xs font-semibold text-[#8a6500] hover:underline dark:text-[#fcc100]"
                    >
                      Tất cả
                    </button>
                  )}
                </div>
                <div className="grid max-h-[280px] grid-cols-2 gap-1 overflow-y-auto pr-1">
                  {quickMusclePills.map(pill => {
                    const active = activeMuscle === pill.id;
                    return (
                      <button
                        key={pill.id}
                        type="button"
                        aria-pressed={active}
                        disabled={pending || (pill.id !== 'all' && !active && pill.count === 0)}
                        title={pill.id !== 'all' && pill.count === 0 ? 'Chưa có bài tập cho nhóm cơ này' : undefined}
                        onClick={() => {
                          navigate({ muscleGroupId: pill.id === 'all' ? '' : pill.id });
                          setOpenFilterMenu(null);
                        }}
                        className={cn(
                          'flex cursor-pointer items-center justify-between rounded-[4px] px-2.5 py-2 text-left text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-40',
                          active
                            ? 'bg-[#fcc100] font-semibold text-black'
                            : 'text-foreground hover:bg-muted',
                        )}
                      >
                        <span className="truncate">{pill.label}</span>
                        <span className={cn('tabular-nums text-[11px]', active ? 'text-black/70' : 'text-muted-foreground')}>
                          {pill.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Dropdown 2: Loại hình */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenFilterMenu(v => (v === 'type' ? null : 'type'))}
              aria-expanded={openFilterMenu === 'type'}
              className={cn(
                'inline-flex h-9 cursor-pointer items-center gap-2 rounded-[4px] border px-3.5 text-sm font-medium transition-colors',
                selectedTypes.length > 0
                  ? 'border-[#fcc100] bg-[#fcc100]/15 text-foreground'
                  : 'border-border bg-card text-foreground hover:border-foreground/35',
              )}
            >
              <span>Loại hình</span>
              {selectedTypes.length > 0 && (
                <span className="rounded bg-[#fcc100] px-1.5 tabular-nums text-[11px] font-bold text-black">
                  {selectedTypes.length}
                </span>
              )}
              <ChevronDown size={14} className="text-muted-foreground" aria-hidden="true" />
            </button>
            {openFilterMenu === 'type' && (
              <div className="absolute left-0 top-11 z-40 w-64 rounded-[8px] border border-border bg-popover p-2.5 shadow-xl">
                {WORKOUT_TYPES.map(type => {
                  const checked = selectedTypes.includes(type.id);
                  const count = facets?.workoutTypes?.[type.id] ?? 0;
                  return (
                    <label
                      key={type.id}
                      className="flex cursor-pointer items-center justify-between rounded-[4px] px-2.5 py-2 text-sm text-foreground hover:bg-muted has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-40"
                    >
                      <span className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          disabled={pending || (count === 0 && !checked)}
                          checked={checked}
                          onChange={() => toggleFilter('workoutTypes', 'workoutType', selectedTypes, type.id)}
                          className="size-4 accent-[#fcc100]"
                        />
                        <span className={checked ? 'font-semibold' : ''}>{type.label}</span>
                      </span>
                      <span className="tabular-nums text-xs text-muted-foreground">{count}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {/* Dropdown 3: Độ khó */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenFilterMenu(v => (v === 'difficulty' ? null : 'difficulty'))}
              aria-expanded={openFilterMenu === 'difficulty'}
              className={cn(
                'inline-flex h-9 cursor-pointer items-center gap-2 rounded-[4px] border px-3.5 text-sm font-medium transition-colors',
                selectedDifficulties.length > 0
                  ? 'border-[#fcc100] bg-[#fcc100]/15 text-foreground'
                  : 'border-border bg-card text-foreground hover:border-foreground/35',
              )}
            >
              <span>Độ khó</span>
              {selectedDifficulties.length > 0 && (
                <span className="rounded bg-[#fcc100] px-1.5 tabular-nums text-[11px] font-bold text-black">
                  {selectedDifficulties.length}
                </span>
              )}
              <ChevronDown size={14} className="text-muted-foreground" aria-hidden="true" />
            </button>
            {openFilterMenu === 'difficulty' && (
              <div className="absolute left-0 top-11 z-40 w-60 rounded-[8px] border border-border bg-popover p-2.5 shadow-xl">
                {DIFFICULTY_LEVELS.map(level => {
                  const checked = selectedDifficulties.includes(level.id);
                  const count = facets?.difficulties?.[String(level.id)] ?? 0;
                  return (
                    <label
                      key={level.id}
                      className="flex cursor-pointer items-center justify-between rounded-[4px] px-2.5 py-2 text-sm text-foreground hover:bg-muted has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-40"
                    >
                      <span className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          disabled={pending || (count === 0 && !checked)}
                          checked={checked}
                          onChange={() => toggleFilter('difficulties', 'difficulty', selectedDifficulties, level.id)}
                          className="size-4 accent-[#fcc100]"
                        />
                        <span className={checked ? 'font-semibold' : ''}>{level.label}</span>
                      </span>
                      <span className="tabular-nums text-xs text-muted-foreground">{count}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {/* Dropdown 4: Dụng cụ */}
          {equipmentList.length > 0 && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenFilterMenu(v => (v === 'equipment' ? null : 'equipment'))}
                aria-expanded={openFilterMenu === 'equipment'}
                className={cn(
                  'inline-flex h-9 cursor-pointer items-center gap-2 rounded-[4px] border px-3.5 text-sm font-medium transition-colors',
                  selectedEquipment.length > 0
                    ? 'border-[#fcc100] bg-[#fcc100]/15 text-foreground'
                    : 'border-border bg-card text-foreground hover:border-foreground/35',
                )}
              >
                <span>Dụng cụ</span>
                {selectedEquipment.length > 0 && (
                  <span className="rounded bg-[#fcc100] px-1.5 tabular-nums text-[11px] font-bold text-black">
                    {selectedEquipment.length}
                  </span>
                )}
                <ChevronDown size={14} className="text-muted-foreground" aria-hidden="true" />
              </button>
              {openFilterMenu === 'equipment' && (
                <div className="absolute left-0 top-11 z-40 w-64 rounded-[8px] border border-border bg-popover p-2.5 shadow-xl">
                  <div className="max-h-[260px] overflow-y-auto pr-1">
                    {equipmentList.map(item => {
                      const checked = selectedEquipment.includes(item.id);
                      const count = facets?.equipment?.[item.id] ?? 0;
                      return (
                        <label
                          key={item.id}
                          className="flex cursor-pointer items-center justify-between rounded-[4px] px-2.5 py-2 text-sm text-foreground hover:bg-muted has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-40"
                        >
                          <span className="flex items-center gap-2.5">
                            <input
                              type="checkbox"
                              disabled={pending || (count === 0 && !checked)}
                              checked={checked}
                              onChange={() => toggleFilter('equipmentIds', 'equipmentId', selectedEquipment, item.id)}
                              className="size-4 accent-[#fcc100]"
                            />
                            <span className={checked ? 'font-semibold' : ''}>{item.labelVi}</span>
                          </span>
                          <span className="tabular-nums text-xs text-muted-foreground">{count}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Active Filter Reset */}
        <div className="flex items-center gap-3">
          {activeFilterCount > 0 ? (
            <button
              type="button"
              onClick={() => { resetAllFilters(); setOpenFilterMenu(null); }}
              className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[#8a6500] hover:underline dark:text-[#fcc100]"
            >
              <RotateCcw size={13} aria-hidden="true" />
              <span>Xóa bộ lọc ({activeFilterCount})</span>
            </button>
          ) : (
            <span className="hidden text-xs text-muted-foreground lg:inline">
              Chọn bộ lọc để thu hẹp danh sách bài tập
            </span>
          )}
        </div>
      </div>

      {/* ─── 3. FULL-WIDTH BOOSTCAMP CATALOG GRID ─── */}
      <div className="mt-6 flex-1">
        <section className="min-w-0 flex-1">
          {pending && (
            <p role="status" className="mb-3 text-xs text-muted-foreground">
              Đang cập nhật…
            </p>
          )}

          {!results ? (
            <div role="alert" className="flex flex-col items-center justify-center rounded-[10px] border border-border bg-card p-10 text-center">
              <p className="text-sm font-semibold text-foreground">Chưa tải được danh sách bài tập.</p>
              <p className="mt-1 text-xs text-muted-foreground">Kiểm tra kết nối hoặc tải lại trang.</p>
              <button
                type="button"
                className="mt-4 inline-flex h-9 cursor-pointer items-center rounded-[4px] bg-[#fcc100] px-4 text-xs font-semibold text-black transition-colors hover:bg-[#ffd429]"
                onClick={() => startTransition(() => router.refresh())}
              >
                Thử lại
              </button>
            </div>
          ) : paginatedExercises.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-[10px] border border-dashed border-border bg-card/50 py-20 text-center">
              <Dumbbell className="mb-3 h-9 w-9 stroke-[1.5] text-muted-foreground" aria-hidden="true" />
              <p className="text-sm font-semibold text-foreground">
                Không có bài tập phù hợp
              </p>
              <p className="mt-1.5 max-w-sm px-4 text-sm text-muted-foreground">
                {urlQuery
                  ? `Không tìm thấy “${urlQuery}”. Thử từ khóa ngắn hơn, viết không dấu, tên tiếng Anh (ví dụ “push up”) hoặc bỏ bớt bộ lọc.`
                  : activeFilterCount > 1
                    ? 'Bộ lọc đang chọn quá hẹp. Bỏ bớt một bộ lọc để xem thêm bài tập.'
                    : 'Thư viện chưa có bài tập cho lựa chọn này. Hãy chọn nhóm cơ hoặc dụng cụ khác.'}
              </p>
              <button
                type="button"
                onClick={resetAllFilters}
                className="mt-5 inline-flex h-9 cursor-pointer items-center rounded-[4px] bg-[#fcc100] px-4 text-xs font-semibold text-black transition-colors hover:bg-[#ffd429]"
              >
                Đặt lại bộ lọc
              </button>
            </div>
          ) : viewMode === 'grid' ? (
            <div className={cn('mb-10 grid grid-cols-2 gap-3 transition-opacity duration-200 sm:gap-5 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5', pending && 'opacity-60')}>
              {paginatedExercises.map((exercise, index) => {
                const diffObj = DIFFICULTY_LEVELS.find(d => d.id === exercise.difficulty);
                const typeLabel = WORKOUT_TYPES.find(t => t.id === exercise.workoutType)?.label.replace(/ \(.*\)$/, '');
                const mediaImage = exercise.media?.find(m => m.kind === 'IMAGE')?.url;
                const hasPose = Object.hasOwn(poseLinks, exercise.id);
                const primaryMuscle = exercise.primaryMuscleIds?.[0]
                  ? muscleMap.get(exercise.primaryMuscleIds[0]) || exercise.primaryMuscleIds[0]
                  : null;
                const primaryEquip = exercise.equipmentIds?.[0]
                  ? equipmentMap.get(exercise.equipmentIds[0]) || exercise.equipmentIds[0]
                  : null;
                const isEasy = (exercise.difficulty ?? 2) <= 2;

                return (
                  <article
                    key={exercise.id}
                    onClick={() => setPreviewExercise(exercise)}
                    className="group flex cursor-pointer flex-col overflow-hidden rounded-[10px] border border-border bg-card transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:border-foreground/30 hover:shadow-lift dark:hover:border-white/25"
                  >
                    {/* Square Media Surface with Boostcamp top-right dark badge */}
                    <div className="relative flex aspect-square w-full items-center justify-center overflow-hidden bg-muted/70 select-none">
                      {hasPose && (
                        <Link
                          href={'/app/tap-ai?exercise=' + encodeURIComponent(poseLinks[exercise.id])}
                          onClick={event => event.stopPropagation()}
                          aria-label={`Tập trong Phòng tập AI: ${exercise.nameVi}`}
                          className="absolute top-1.5 right-1.5 z-10 inline-flex min-h-9 items-center gap-1 rounded-[4px] bg-black/80 px-2.5 text-[11px] font-bold text-[#fcc100] no-underline backdrop-blur-xs transition-colors hover:bg-black"
                        >
                          <Camera size={11} aria-hidden="true" />
                          <span>Phòng tập AI</span>
                        </Link>
                      )}

                      <div className="bc-card-zoom flex h-full w-full items-center justify-center">
                        {mediaImage ? (
                          <img
                            src={mediaImage}
                            alt={exercise.nameVi}
                            className="h-full w-full object-cover"
                            loading={index < 3 ? 'eager' : 'lazy'}
                            fetchPriority={index === 0 ? 'high' : undefined}
                            decoding="async"
                          />
                        ) : (
                          <ExerciseBlueprintArt
                            exerciseId={exercise.slug || exercise.id}
                            className="h-full w-full object-cover"
                          />
                        )}
                      </div>
                    </div>

                    {/* Boostcamp .pg-card Body */}
                    <div className="flex flex-1 flex-col justify-between p-3.5">
                      <div>
                        {diffObj && (
                          <span
                            className={cn(
                              'inline-block rounded-[4px] px-2 py-0.5 text-[11px] font-semibold',
                              isEasy
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                                : 'bg-[#fcc100]/15 text-[#8a6500] dark:text-[#fcc100]',
                            )}
                          >
                            {diffObj.label}
                          </span>
                        )}

                        <h3 className="mt-2 text-[15px] font-bold leading-snug text-foreground line-clamp-1 group-hover:text-[#8a6500] dark:group-hover:text-[#fcc100]">
                          {exercise.nameVi}
                        </h3>

                        <p className="mt-1 text-xs text-muted-foreground line-clamp-1">
                          {[primaryMuscle, primaryEquip].filter(Boolean).join(' · ')}
                        </p>
                      </div>

                      <div className="mt-3 flex items-center justify-between gap-2 border-t border-border/70 pt-2.5 tabular-nums text-[11px] text-muted-foreground">
                        <span className="truncate font-sans">{typeLabel ?? ''}</span>
                        <Link
                          href={`/bai-tap/${exercise.slug || exercise.id}`}
                          aria-label={`Chi tiết: ${exercise.nameVi}`}
                          onClick={event => event.stopPropagation()}
                          className="-my-2 inline-flex min-h-10 items-center gap-1 px-1 font-sans text-xs font-semibold text-foreground/85 no-underline hover:text-[#8a6500] dark:hover:text-[#fcc100]"
                        >
                          <span>Chi tiết</span>
                          <ArrowRight size={12} aria-hidden="true" />
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            /* Clean List View */
            <div className="mb-10 divide-y divide-border border-y border-border">
              {paginatedExercises.map((exercise, index) => {
                const mediaImage = exercise.media?.find(m => m.kind === 'IMAGE')?.url;
                const hasPose = Object.hasOwn(poseLinks, exercise.id);
                const diffObj = DIFFICULTY_LEVELS.find(d => d.id === exercise.difficulty);
                return (
                  <article
                    key={exercise.id}
                    onClick={() => setPreviewExercise(exercise)}
                    className="group flex cursor-pointer items-center gap-4 py-3.5 transition-colors hover:bg-muted/40"
                  >
                    <div className="flex h-16 w-20 shrink-0 items-center justify-center bg-muted/70 p-2">
                      {mediaImage ? (
                        <img
                          src={mediaImage}
                          alt={exercise.nameVi}
                          className="h-full w-full object-contain"
                          loading={index < 4 ? 'eager' : 'lazy'}
                          fetchPriority={index === 0 ? 'high' : undefined}
                          decoding="async"
                        />
                      ) : (
                        <ExerciseBlueprintArt
                          exerciseId={exercise.slug || exercise.id}
                          className="h-full w-full object-contain"
                        />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <h4 className="truncate text-sm font-semibold text-foreground group-hover:text-primary">
                          {exercise.nameVi}
                        </h4>
                        {diffObj && <span className="tabular-nums text-[11px] text-muted-foreground">{diffObj.text}</span>}
                        {hasPose && (
                          <Link
                            href={'/app/tap-ai?exercise=' + encodeURIComponent(poseLinks[exercise.id])}
                            onClick={event => event.stopPropagation()}
                            className="-my-1.5 inline-flex min-h-8 items-center rounded-[4px] bg-[#fcc100] px-2.5 text-[10px] font-bold text-black no-underline"
                          >
                            Phòng tập AI
                          </Link>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {exercise.summary}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center pr-2">
                      <Link
                        href={`/bai-tap/${exercise.slug || exercise.id}`}
                        aria-label={`Chi tiết: ${exercise.nameVi}`}
                        onClick={event => event.stopPropagation()}
                        className="-my-2 inline-flex min-h-10 items-center gap-1 px-1 text-xs font-medium text-foreground/80 no-underline hover:text-primary"
                      >
                        <span>Chi tiết</span>
                        <ArrowRight size={12} aria-hidden="true" />
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex flex-col gap-3 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="tabular-nums text-xs text-muted-foreground">
                Trang {currentPage} / {totalPages}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={pending || currentPage <= 1}
                  onClick={() => navigate({ page: String(currentPage - 1) })}
                  className="inline-flex h-8 cursor-pointer items-center justify-center rounded-full border border-border bg-card px-3 text-xs font-medium text-foreground hover:border-foreground disabled:cursor-not-allowed disabled:opacity-40"
                >
                  ← Trước
                </button>

                {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => {
                  const active = page === currentPage;
                  return (
                    <button
                      key={page}
                      type="button"
                      disabled={pending}
                      aria-current={active ? 'page' : undefined}
                      onClick={() => navigate({ page: String(page) })}
                      className={cn(
                        'inline-flex h-8 min-w-8 cursor-pointer items-center justify-center rounded-full px-2.5 tabular-nums text-xs font-semibold transition-colors',
                        active
                          ? 'bg-foreground text-background'
                          : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                      )}
                    >
                      {page}
                    </button>
                  );
                })}

                <button
                  type="button"
                  disabled={pending || currentPage >= totalPages}
                  onClick={() => navigate({ page: String(currentPage + 1) })}
                  className="inline-flex h-8 cursor-pointer items-center justify-center rounded-full border border-border bg-card px-3 text-xs font-medium text-foreground hover:border-foreground disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Sau
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      {drawerOpen && (
        <ExerciseFilterDrawer
          pending={pending}
          facets={facets}
          equipmentList={equipmentList}
          selectedTypes={selectedTypes}
          selectedDifficulties={selectedDifficulties}
          selectedEquipment={selectedEquipment}
          onToggleFilter={toggleFilter}
          onClear={() => navigate({ workoutTypes: '', workoutType: '', difficulties: '', difficulty: '', equipmentIds: '', equipmentId: '' })}
          onClose={() => setDrawerOpen(false)}
        />
      )}

      {previewExercise && (
        <ExercisePreviewModal
          exercise={previewExercise}
          poseId={previewPoseId}
          onClose={() => setPreviewExercise(null)}
        />
      )}
    </div>
  );
}
