'use client';

import * as React from 'react';
import Link from 'next/link';
import { Archive, ChevronLeft, ChevronRight, Copy, Dumbbell, Eye, Globe, PlusCircle, PencilLine, RotateCcw } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { cms, CmsError, dateLabel, errorMessage, type Exercise, type Page } from './cms';
import { cn } from '../../lib/utils';
import { DeleteArchivedExercise } from './delete-exercise';
import { cmsAction, cmsToolbar, cmsInput, cmsPanel, cmsTableHead } from './cms-design';
import { LoadError, useCmsPage } from './cms-request';
import { toast } from '../../lib/toast';
import { actionLabels, canApply, ExerciseListActionDialog, type ActionRequest, type ActionResult, type ListAction } from './exercise-list-actions';

type MediaInfo = { uploadId: string; kind: string };

/** Media id → upload, read once per page so each row can show its first image. */
function useMediaIndex(enabled: boolean) {
  const [index, setIndex] = React.useState<Map<string, MediaInfo>>();
  React.useEffect(() => {
    if (!enabled) return;
    let active = true;
    void (async () => {
      const map = new Map<string, MediaInfo>();
      let cursor: string | null = null;
      do {
        const { data }: { data: Page<{ id: string; data: Record<string, unknown> }> } =
          await cms('/content/media?limit=100' + (cursor ? '&cursor=' + encodeURIComponent(cursor) : ''));
        for (const item of data.items) {
          if (typeof item.data.uploadId === 'string') map.set(item.id, { uploadId: item.data.uploadId, kind: String(item.data.kind) });
        }
        cursor = data.nextCursor;
      } while (cursor && active);
      if (active) setIndex(map);
    })().catch(() => {});
    return () => { active = false; };
  }, [enabled]);
  return index;
}

function Thumb({ media }: { media?: MediaInfo }) {
  const ref = React.useRef<HTMLSpanElement>(null);
  const [url, setUrl] = React.useState('');
  React.useEffect(() => {
    const node = ref.current;
    if (!node || !media || media.kind !== 'IMAGE') return;
    const controller = new AbortController();
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      void cms<{ url: string }>('/media-uploads/' + encodeURIComponent(media.uploadId) + '/preview', { signal: controller.signal })
        .then(result => { if (!controller.signal.aborted) setUrl(result.data.url); }).catch(() => {});
    }, { rootMargin: '100px' });
    observer.observe(node);
    return () => { observer.disconnect(); controller.abort(); };
  }, [media]);
  return <span ref={ref} aria-hidden="true" className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-lg border border-primary/20 bg-primary/10 text-primary">
    {url ? <img src={url} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-cover" onError={() => setUrl('')} /> : <Dumbbell className="size-4" />}
  </span>;
}

const listActions = Object.keys(actionLabels) as ListAction[];
const rowActions = listActions.filter(action => action !== 'delete');
const actionIcons = { publish: Globe, unpublish: Archive, archive: Archive, restore: RotateCcw };
const rowLabels = { publish: 'Công bố', unpublish: 'Gỡ', archive: 'Lưu trữ', restore: 'Khôi phục' };
const rowAction = 'mr-1 inline-flex h-8 items-center gap-1 px-2 text-xs font-medium rounded-md align-middle text-muted-foreground hover:bg-muted hover:text-primary focus-visible:outline-2 focus-visible:outline-primary';

function StatusBadge({ status }: { status: Exercise['status'] }) {
  const isPub = status === 'PUBLISHED';
  const isDraft = status === 'DRAFT';
  const label = isPub ? 'Đang công khai' : isDraft ? 'Bản nháp' : 'Đã gỡ';

  return (
    <span
      className={cn(
        'cms-badge inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-medium border',
        isPub
          ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-400'
          : isDraft
          ? 'border-amber-500/25 bg-amber-500/10 text-amber-400'
          : 'border-slate-500/25 bg-slate-500/10 text-slate-400',
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'size-1.5 rounded-full',
          isPub
            ? 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.8)]'
            : isDraft
            ? 'bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.8)]'
            : 'bg-slate-400',
        )}
      />
      {label}
    </span>
  );
}

export function ExerciseList({
  search, status, sort, page = 1, muscleLabels, recent = false, stats, muscle, equipment, difficulty, equipmentLabels = {},
}: {
  search?: string;
  status?: string;
  sort?: string;
  page?: number;
  muscleLabels: Record<string, string>;
  recent?: boolean;
  stats?: React.ReactNode;
  muscle?: string;
  equipment?: string;
  difficulty?: string;
  equipmentLabels?: Record<string, string>;
}) {
  const params = new URLSearchParams();
  if (recent) params.set('limit', '5');
  if (search) params.set('q', search);
  if (status) params.set('status', status);
  if (sort) params.set('sort', sort);
  if (muscle) params.set('muscle', muscle);
  if (equipment) params.set('equipment', equipment);
  if (difficulty) params.set('difficulty', difficulty);
  const first = params.toString();
  if (!recent) params.set('page', String(page));
  const { data, error, retry } = useCmsPage<Page<Exercise> & { pagination?: ExercisePagination }>('/exercises?' + params);
  const [notice, setNotice] = React.useState('');
  const mediaIndex = useMediaIndex(!recent);
  const [selection, setSelection] = React.useState(new Map<string, Exercise>());
  const [selectingAll, setSelectingAll] = React.useState(false);
  const selectionLoad = React.useRef<AbortController>(null);
  const [request, setRequest] = React.useState<ActionRequest>();
  const [result, setResult] = React.useState<ActionResult>();
  const [statsVersion, setStatsVersion] = React.useState(0);
  const items = data?.items ?? [];
  const selected = Array.from(selection.values());
  const total = data?.pagination?.total ?? items.length;
  const allSelected = total > 0 && selected.length === total && items.every(item => selection.has(item.id));
  const pageCheckbox = React.useRef<HTMLInputElement>(null);
  React.useEffect(() => {
    if (pageCheckbox.current) pageCheckbox.current.indeterminate = selected.length > 0 && !allSelected;
  }, [data, selected.length, allSelected]);
  React.useEffect(() => () => selectionLoad.current?.abort(), []);

  async function selectAll() {
    if (selectingAll || selectionLoad.current) return;
    setNotice('');
    if (total === items.length) {
      setSelection(new Map(items.map(item => [item.id, item])));
      return;
    }
    const controller = new AbortController();
    selectionLoad.current = controller;
    setSelectingAll(true);
    try {
      const query = new URLSearchParams(first);
      const matches = new Map<string, Exercise>();
      let cursor: string | null;
      do {
        const { data: batch } = await cms<Page<Exercise>>('/exercises?' + query, { signal: controller.signal });
        for (const item of batch.items) matches.set(item.id, item);
        cursor = batch.nextCursor;
        if (cursor && (cursor === query.get('cursor') || matches.size >= total || batch.items.length === 0)) {
          throw new CmsError(400, 'INVALID_CURSOR');
        }
        if (cursor) query.set('cursor', cursor);
      } while (cursor);
      if (matches.size !== total || items.some(item => !matches.has(item.id))) {
        throw new CmsError(400, 'INVALID_CURSOR');
      }
      if (!controller.signal.aborted) setSelection(matches);
    } catch (error) {
      if (!controller.signal.aborted) {
        setNotice('Chưa chọn được toàn bộ bài tập. ' + errorMessage(error));
        retry();
      }
    } finally {
      selectionLoad.current = null;
      if (!controller.signal.aborted) setSelectingAll(false);
    }
  }

  function refresh() {
    retry();
    setStatsVersion(value => value + 1);
  }

  function complete(next: ActionResult) {
    setRequest(undefined);
    setNotice('');
    setSelection(new Map(next.failed.map(({ exercise }) => [exercise.id, exercise])));
    setResult(next);
    refresh();
  }

  return (
    <div className="space-y-4">
      <React.Fragment key={statsVersion}>{stats}</React.Fragment>
      {notice && <p role="status" className="rounded-md border border-border bg-card px-4 py-2 text-sm">{notice}</p>}
      {result && <div className="space-y-2 rounded-md border border-border bg-card px-4 py-3 text-sm">
        <p role="status">Thành công {result.succeeded} bài{result.failed.length > 0 && ` · Chưa xử lý được ${result.failed.length} bài`}</p>
        {result.failed.length > 0 && <ul className="list-disc space-y-1 pl-5">
          {result.failed.map(({ exercise, message }) => <li key={exercise.id}>
            <Link href={'/admin/bai-tap/' + exercise.id} className="font-medium text-primary underline">{exercise.nameVi}</Link> · {message}
          </li>)}
        </ul>}
      </div>}
      <div className={cmsPanel + " overflow-hidden"}>
      {!recent && <form action="/admin/bai-tap" method="get" className={cmsToolbar}>
        <h2 className="mr-auto text-sm font-semibold">Danh sách bài tập</h2>
        <label className="w-60">
          <span className="sr-only">Tìm bài tập</span>
          <input type="search" name="q" defaultValue={search} maxLength={100} placeholder="Tên, mã hoặc slug" className={cmsInput} />
        </label>
        <label>
          <span className="sr-only">Trạng thái</span>
          <select name="status" defaultValue={status ?? ''} className={cmsInput}>
            <option value="">Tất cả trạng thái</option>
            <option value="DRAFT">Bản nháp</option>
            <option value="PUBLISHED">Đang công khai</option>
            <option value="ARCHIVED">Đã gỡ</option>
          </select>
        </label>
        {([['muscle', 'Mọi nhóm cơ', muscle, Object.entries(muscleLabels)],
          ['equipment', 'Mọi dụng cụ', equipment, Object.entries(equipmentLabels)],
          ['difficulty', 'Mọi độ khó', difficulty, ['1', '2', '3', '4', '5'].map(level => [level, 'Độ khó ' + level])]] as const)
          .map(([name, all, value, options]) => <label key={name}>
            <span className="sr-only">{all}</span>
            <select name={name} defaultValue={value ?? ''} className={cmsInput}>
              <option value="">{all}</option>
              {options.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>)}
        <label>
          <span className="sr-only">Sắp xếp</span>
          <select name="sort" defaultValue={sort ?? 'updated_desc'} className={cmsInput}>
            <option value="updated_desc">Mới cập nhật</option>
            <option value="name_asc">Tên A–Z</option>
          </select>
        </label>
        <button type="submit" className="h-9 rounded-md border border-border px-3 text-sm font-semibold hover:bg-muted">Lọc</button>
        {(search || status || muscle || equipment || difficulty || sort === 'name_asc') && <Link href="/admin/bai-tap" className="px-2 py-2 text-sm text-primary">Xóa bộ lọc</Link>}
        <Link href="/admin/bai-tap/moi" className={cmsAction}><PlusCircle aria-hidden="true" className="size-4" /> Thêm bài tập</Link>
      </form>}
      {error ? <div className="px-4"><LoadError error={error} retry={retry} /></div> : !data ? (
        <p role="status" className="p-5 text-sm text-muted-foreground">Đang tải bài tập…</p>
      ) : !data.items.length ? (
        <div className="p-8 text-center">
          <h2 className="font-semibold">{search || status || muscle || equipment || difficulty ? 'Không tìm thấy bài phù hợp' : 'Kho chưa có bài tập'}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{search || status || muscle || equipment || difficulty ? 'Thay đổi bộ lọc để tìm bài khác.' : 'Thêm bài đầu tiên và lưu bản nháp để bắt đầu.'}</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          {!recent && (selectingAll || selected.length > 0) && <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
            <span role="status" className="mr-2 text-sm font-medium">
              {selectingAll ? 'Đang chọn tất cả bài tập…' : `Đã chọn ${selected.length} bài`}
            </span>
            {listActions.map(action => {
              const eligible = selected.filter(item => canApply(action, item));
              if (!eligible.length) return null;
              return <Button key={action} type="button" variant="outline" size="sm" disabled={selectingAll}
                className={action === 'delete' ? 'text-destructive' : undefined}
                onClick={() => setRequest({ action, exercises: eligible })}>{actionLabels[action]} ({eligible.length})</Button>;
            })}
            <Button type="button" variant="ghost" size="sm" disabled={selectingAll} onClick={() => setSelection(new Map())}>Bỏ chọn</Button>
          </div>}
          <table className="w-full min-w-[860px] text-left text-sm" aria-label="Danh sách bài tập">
            <thead className={cmsTableHead}>
              <tr>
                {!recent && <th scope="col" className="w-10 pl-4">
                  <input ref={pageCheckbox} type="checkbox" aria-label="Chọn tất cả bài tập" title={search || status ? 'Chọn tất cả bài khớp bộ lọc' : 'Chọn tất cả bài trong kho'}
                    className="size-4 accent-primary" disabled={selectingAll} checked={allSelected}
                    onChange={event => {
                      if (event.target.checked) void selectAll();
                      else setSelection(new Map());
                    }} />
                </th>}
                {['Bài tập', 'Nhóm cơ chính', 'Trạng thái', 'Cập nhật', 'Thao tác'].map(title => <th key={title} scope="col" className="px-4 py-3 font-medium">{title}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.items.map(exercise => {
                const draftPending = exercise.status === 'PUBLISHED' && exercise.draftVersion > (exercise.publishedVersion ?? 0);
                const edit = '/admin/bai-tap/' + exercise.id;
                return <tr key={exercise.id} className="hover:bg-muted/50 transition-colors group">
                  {!recent && <td className="pl-4">
                    <input type="checkbox" aria-label={'Chọn ' + exercise.nameVi} className="size-4 accent-primary"
                      disabled={selectingAll} checked={selection.has(exercise.id)} onChange={event => {
                        const checked = event.target.checked;
                        setSelection(previous => {
                          const next = new Map(previous);
                          if (checked) next.set(exercise.id, exercise);
                          else next.delete(exercise.id);
                          return next;
                        });
                      }} />
                  </td>}
                  <th scope="row" className="px-4 py-3 font-normal">
                    <div className="flex items-center gap-3">
                      <Thumb media={mediaIndex?.get(exercise.mediaIds?.[0] ?? '')} />
                      <div>
                        <Link href={edit} className="font-semibold text-foreground hover:text-primary transition-colors">
                          {exercise.nameVi}
                        </Link>
                        <span className="block text-[12px] font-mono text-muted-foreground">{exercise.id}</span>
                      </div>
                    </div>
                  </th>
                  <td className="px-4 py-3 text-muted-foreground">
                    <div className="flex flex-wrap gap-1">
                      {exercise.primaryMuscleIds.length ? exercise.primaryMuscleIds.map(id => (
                        <span key={id} className="rounded-md border border-border bg-background px-2 py-0.5 text-xs text-muted-foreground">
                          {muscleLabels[id] ?? id}
                        </span>
                      )) : <span className="text-xs text-muted-foreground/60">Chưa chọn</span>}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={exercise.status} />
                    {draftPending && <span className="mt-1 block text-[12px] font-mono text-amber-600 dark:text-amber-400">Có bản nháp mới</span>}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground font-mono">{dateLabel(exercise.updatedAt)}</td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <Link href={edit} aria-label={'Mở ' + exercise.nameVi} title="Chỉnh sửa bài tập" className={rowAction}>
                      <PencilLine aria-hidden="true" className="size-4" />Sửa
                    </Link>
                    <Link href={edit + '/xem-truoc'} aria-label={'Xem trước ' + exercise.nameVi} title="Xem trước" className={rowAction}>
                      <Eye aria-hidden="true" className="size-4" />Xem
                    </Link>
                    {!recent && <Link href={'/admin/bai-tap/moi?from=' + exercise.id} aria-label={'Nhân bản ' + exercise.nameVi} title="Tạo bài mới từ bài này" className={rowAction}>
                      <Copy aria-hidden="true" className="size-4" />Nhân bản
                    </Link>}
                    {!recent && rowActions.filter(action => canApply(action, exercise)).map(action => {
                      const Icon = actionIcons[action];
                      return <button key={action} type="button" aria-label={actionLabels[action] + ' ' + exercise.nameVi}
                        title={actionLabels[action]} className={rowAction} disabled={selectingAll}
                        onClick={() => setRequest({ action, exercises: [exercise] })}>
                        <Icon aria-hidden="true" className="size-4" />{rowLabels[action]}
                      </button>;
                    })}
                    {!recent && !selectingAll && exercise.status === 'ARCHIVED' && <DeleteArchivedExercise exercise={exercise} onDeleted={name => {
                      setSelection(previous => {
                        const next = new Map(previous);
                        next.delete(exercise.id);
                        return next;
                      });
                      setNotice('Đã xóa bài tập: ' + name);
                      setResult(undefined);
                      toast.success('Đã xóa bài tập', name);
                      refresh();
                    }} />}
                  </td>
                </tr>;
              })}
            </tbody>
          </table>
        </div>
      )}
      {!recent && data?.pagination && data.pagination.total > 0 && <ExercisePages pagination={data.pagination} filters={first} />}
      </div>
      {request && <ExerciseListActionDialog request={request} onClose={() => setRequest(undefined)} onComplete={complete} />}
    </div>
  );
}

type ExercisePagination = { page: number; pageSize: number; total: number };

function ExercisePages({ pagination, filters }: { pagination: ExercisePagination; filters: string }) {
  const { page, pageSize, total } = pagination;
  const last = Math.ceil(total / pageSize);
  const pages = [1];
  for (let number = Math.max(2, page - 1); number <= Math.min(last - 1, page + 1); number++) {
    pages.push(number);
  }
  if (last > 1) pages.push(last);

  function href(number: number) {
    const params = new URLSearchParams(filters);
    if (number > 1) params.set('page', String(number));
    return '/admin/bai-tap' + (params.size ? '?' + params : '');
  }

  const button = 'inline-flex size-8 items-center justify-center rounded-md border border-border text-sm hover:bg-muted';
  return <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3">
    <p className="text-sm text-muted-foreground">
      {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} trên {total} bài tập
    </p>
    {last > 1 && <nav aria-label="Phân trang bài tập" className="flex flex-wrap items-center gap-1">
      {page > 1 && <Link href={href(page - 1)} aria-label="Trang trước" className={button}><ChevronLeft aria-hidden="true" className="size-4" /></Link>}
      {pages.map((number, index) => <React.Fragment key={number}>
        {index > 0 && number - pages[index - 1] > 1 && <span aria-hidden="true" className="px-1 text-muted-foreground">…</span>}
        {number === page
          ? <span aria-current="page" aria-label={'Trang ' + number} className="inline-flex size-8 items-center justify-center rounded-md bg-primary text-sm font-semibold text-primary-foreground">{number}</span>
          : <Link href={href(number)} aria-label={'Trang ' + number} className={button}>{number}</Link>}
      </React.Fragment>)}
      {page < last && <Link href={href(page + 1)} aria-label="Trang tiếp theo" className={button}><ChevronRight aria-hidden="true" className="size-4" /></Link>}
    </nav>}
  </div>;
}
