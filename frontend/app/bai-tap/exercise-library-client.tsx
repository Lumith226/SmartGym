'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Camera, Search } from 'lucide-react';
import { type CatalogFacets, type ExerciseCard, type TaxonomyItem } from '../catalog';
import { ExerciseBlueprintArt } from '../../components/exercise-blueprint-art';
import { cn } from '../../lib/utils';
import { DIFFICULTY_LEVELS, WORKOUT_TYPES } from './exercise-library-constants';
import { Dropdown } from '../../components/ui/dropdown-select';

interface Props {
  results?: { items: ExerciseCard[]; totalCount: number; totalPages: number; page: number; pageSize: number };
  muscleGroups: TaxonomyItem[];
  equipmentList: TaxonomyItem[];
  facets?: CatalogFacets;
  totalCount: number;
  poseLinks: Record<string, string>;
  placeCounts: Record<string, number>;
}

export function ExerciseLibraryClient({
  results,
  muscleGroups,
  equipmentList,
  facets,
  totalCount,
  poseLinks,
  placeCounts,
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
  // Phones show the posters first; the filters open on request.
  const [open, setOpen] = React.useState(false);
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

  const listParam = (name: string, legacy: string) =>
    (searchParams.get(name) ?? searchParams.get(legacy) ?? '').split(',').filter(Boolean);
  const selectedTypes = listParam('workoutTypes', 'workoutType');
  const selectedEquipment = listParam('equipmentIds', 'equipmentId');
  const selectedDifficulties = listParam('difficulties', 'difficulty').map(Number);
  const place = searchParams.get('place') ?? '';
  const aiOnly = searchParams.get('ai') === '1';
  const aiCount = Object.keys(poseLinks).length;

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

  const paginatedExercises = results?.items ?? [];
  const totalPages = results?.totalPages ?? 1;
  const currentPage = results?.page ?? 1;
  const activeFilterCount = (activeMuscle !== 'all' ? 1 : 0) + selectedDifficulties.length + selectedTypes.length + selectedEquipment.length + (urlQuery ? 1 : 0) + (place ? 1 : 0) + (aiOnly ? 1 : 0);

  function resetAllFilters() {
    clearTimeout(searchTimer.current);
    setSearchQuery('');
    submittedQuery.current = urlQuery ? '' : undefined;
    startTransition(() => router.replace('/bai-tap', { scroll: false }));
  }

  const group = (title: string, rows: { id: string; label: string; count: number; checked: boolean; toggle: () => void }[]) => (
    <fieldset className="mt-4 border-t border-border pt-3">
      <legend className="float-left mb-2 w-full font-display text-xl font-normal text-muted-foreground uppercase">{title}</legend>
      {rows.map(row => (
        <label key={row.id} className="clear-both flex cursor-pointer items-center gap-2 py-1 text-sm has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-40">
          <input type="checkbox" checked={row.checked} disabled={pending || (!row.checked && row.count === 0)} onChange={row.toggle} className="size-4 accent-primary" />
          <span className="flex-1">{row.label}</span>
          <span className="text-xs text-muted-foreground tabular-nums">{row.count}</span>
        </label>
      ))}
    </fieldset>
  );
  const PAGE_BUTTON = 'inline-flex h-10 min-w-10 cursor-pointer items-center justify-center border border-border bg-card px-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40';

  return (
    <div className="grid w-full content-start items-start gap-3 p-3 lg:grid-cols-[17rem_1fr]">
      <aside aria-label="Bộ lọc bài tập" className="bg-muted p-4">
        <h1 className="text-2xl font-bold text-foreground">Thư viện bài tập</h1>
        <p role="status" className="text-sm text-muted-foreground"><b className="text-lg text-foreground tabular-nums">{results?.totalCount ?? totalCount}</b> bài tập</p>
        <div className="relative mt-3">
          <Search size={15} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search" aria-label="Lọc tên bài tập" maxLength={100} value={searchQuery} placeholder="Tìm bài tập..."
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
              if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); navigate({}); }
            }}
            className="h-11 w-full border border-border bg-input pr-3 pl-9 text-sm text-foreground focus:border-primary focus:outline-none"
          />
        </div>
        <Dropdown ariaLabel="Sắp xếp bài tập" value={sortBy} disabled={pending} onValueChange={v => navigate({ sort: v })} className="mt-2"
          options={[{ value: '', label: 'Sắp xếp: mặc định' }, { value: 'diff-asc', label: 'Độ khó tăng dần' }, { value: 'diff-desc', label: 'Độ khó giảm dần' }, { value: 'name', label: 'Tên A–Z' }]} />
        <button type="button" aria-expanded={open} onClick={() => setOpen(v => !v)} className="mt-2 h-10 w-full cursor-pointer border border-border bg-card text-sm font-semibold lg:hidden">
          {open ? 'Ẩn bộ lọc' : `Bộ lọc${activeFilterCount ? ` (${activeFilterCount})` : ''}`}
        </button>
        <div className={cn(!open && 'max-lg:hidden')}>
          {group('Tập ở đâu', ([['HOME_BODYWEIGHT', 'Tại nhà, không dụng cụ'], ['HOME_EQUIPMENT', 'Tại nhà, có dụng cụ'], ['GYM', 'Phòng gym']] as const).map(([id, label]) => ({ id, label, count: placeCounts[id] ?? 0, checked: place === id, toggle: () => navigate({ place: place === id ? '' : id }) })))}
          {aiCount > 0 && group('Phòng tập AI', [{ id: 'ai', label: 'Có chấm bằng AI', count: aiCount, checked: aiOnly, toggle: () => navigate({ ai: aiOnly ? '' : '1' }) }])}
          {group('Nhóm cơ', muscleGroups.map(g => ({ id: g.id, label: g.labelVi, count: facets?.muscleGroups?.[g.id] ?? 0, checked: activeMuscle === g.id, toggle: () => navigate({ muscleGroupId: activeMuscle === g.id ? '' : g.id }) })))}
          {group('Loại hình', WORKOUT_TYPES.map(t => ({ id: t.id, label: t.label, count: facets?.workoutTypes?.[t.id] ?? 0, checked: selectedTypes.includes(t.id), toggle: () => toggleFilter('workoutTypes', 'workoutType', selectedTypes, t.id) })))}
          {group('Độ khó', DIFFICULTY_LEVELS.map(l => ({ id: String(l.id), label: l.label, count: facets?.difficulties?.[String(l.id)] ?? 0, checked: selectedDifficulties.includes(l.id), toggle: () => toggleFilter('difficulties', 'difficulty', selectedDifficulties, l.id) })))}
          {group('Dụng cụ', equipmentList.map(e => ({ id: e.id, label: e.labelVi, count: facets?.equipment?.[e.id] ?? 0, checked: selectedEquipment.includes(e.id), toggle: () => toggleFilter('equipmentIds', 'equipmentId', selectedEquipment, e.id) })))}
        </div>
        {activeFilterCount > 0 && <button type="button" onClick={resetAllFilters} className="mt-4 cursor-pointer text-sm font-semibold text-primary-ink">Xóa bộ lọc ({activeFilterCount})</button>}
      </aside>

      <section className="min-w-0">
        {!results ? (
          <div role="alert" className="bg-muted p-8 text-center text-sm">
            <p className="font-semibold">Chưa tải được danh sách bài tập.</p>
            <button type="button" onClick={() => startTransition(() => router.refresh())} className="mt-3 cursor-pointer font-semibold text-primary-ink underline">Thử lại</button>
          </div>
        ) : paginatedExercises.length === 0 ? (
          <div className="bg-muted p-8 text-center text-sm text-muted-foreground">
            <p>{urlQuery ? `Không tìm thấy “${urlQuery}”. Thử từ khóa ngắn hơn hoặc bỏ bớt bộ lọc.` : 'Không có bài tập phù hợp bộ lọc.'}</p>
            <button type="button" onClick={resetAllFilters} className="mt-3 cursor-pointer font-semibold text-primary-ink underline">Đặt lại bộ lọc</button>
          </div>
        ) : (
          <ul className={cn('grid grid-cols-2 gap-3 xl:grid-cols-[repeat(auto-fill,minmax(270px,1fr))]', pending && 'opacity-60')}>
            {paginatedExercises.map((exercise, index) => {
              const image = exercise.media?.find(m => m.kind === 'IMAGE')?.url;
              const muscle = exercise.primaryMuscleIds?.[0] ? muscleMap.get(exercise.primaryMuscleIds[0]) : null;
              const equip = exercise.equipmentIds?.[0] ? equipmentMap.get(exercise.equipmentIds[0]) : null;
              const level = DIFFICULTY_LEVELS.find(d => d.id === exercise.difficulty)?.label;
              return (
                <li key={exercise.id} className="relative">
                  <Link href={`/bai-tap/${exercise.slug || exercise.id}`} aria-label={`Chi tiết: ${exercise.nameVi}`}
                    className="flex h-full flex-col items-center gap-2 border border-border bg-card p-3 text-center text-foreground no-underline hover:border-primary">
                    <span className="line-clamp-2 flex min-h-[2.4em] items-center font-display text-xl leading-[1.15] font-extrabold text-balance uppercase sm:text-2xl">{exercise.nameVi}</span>
                    <span className="font-display text-sm text-muted-foreground uppercase">{[muscle, equip].filter(Boolean).join(' · ')}</span>
                    <span className="flex aspect-square w-full items-center justify-center overflow-hidden bg-white">
                      {image
                        ? <img src={image} alt="" className="size-full object-contain" loading={index < 3 ? 'eager' : 'lazy'} decoding="async" />
                        : <ExerciseBlueprintArt exerciseId={exercise.slug || exercise.id} className="size-full object-contain" />}
                    </span>
                    {level && <span className="font-display text-sm font-semibold uppercase">{level}</span>}
                  </Link>
                  {Object.hasOwn(poseLinks, exercise.id) && (
                    <Link href={'/app/tap-ai?exercise=' + encodeURIComponent(poseLinks[exercise.id])} aria-label={`Tập trong Phòng tập AI: ${exercise.nameVi}`}
                      className="absolute top-0 right-0 inline-flex items-center gap-1 bg-primary px-2 py-1 font-display text-xs font-bold text-primary-foreground uppercase no-underline">
                      <Camera size={11} aria-hidden="true" /> AI
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {totalPages > 1 && (
          <nav aria-label="Phân trang" className="mt-4 flex flex-wrap items-center justify-center gap-1">
            <button type="button" className={PAGE_BUTTON} disabled={pending || currentPage <= 1} onClick={() => navigate({ page: String(currentPage - 1) })}>Trước</button>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
              <button key={page} type="button" disabled={pending} aria-current={page === currentPage ? 'page' : undefined} onClick={() => navigate({ page: String(page) })}
                className={cn(PAGE_BUTTON, page === currentPage && 'border-primary bg-primary text-primary-foreground')}>{page}</button>
            ))}
            <button type="button" className={PAGE_BUTTON} disabled={pending || currentPage >= totalPages} onClick={() => navigate({ page: String(currentPage + 1) })}>Sau</button>
          </nav>
        )}
      </section>
    </div>
  );
}
