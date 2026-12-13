'use client';

import * as React from 'react';
import Link from 'next/link';
import { confirmDialog } from '../../../components/ui/confirm-dialog';
import {
  CalendarDays,
  ExternalLink,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { cn } from '../../../lib/utils';
import { CoverPicker } from './cover-picker';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../../../components/ui/dropdown-menu';
import { cmsAction, cmsInput, cmsPanel, cmsTableHead, cmsToolbar } from '../cms-design';
import { Dialog, DialogContent, DialogTitle } from '../../../components/ui/dialog';

interface ScheduleExercise {
  exerciseId: string;
  slug: string;
  nameVi: string;
  sets: number;
  targetReps?: number;
  targetDurationSeconds?: number;
  restSeconds: number;
}

interface ScheduleDay {
  dayIndex: number;
  shortLabel: string;
  fullLabel: string;
  weekday: number;
  title: string;
  durationMin: number;
  isRest: boolean;
  exercises: ScheduleExercise[];
}

type TierKey = '' | 'home_no_equip' | 'full_body' | 'upper_lower' | 'push_pull_legs';

interface ProgramTemplate {
  id: string;
  title: string;
  subtitle: string;
  level: string;
  daysPerWeek: number;
  durationWeeks: number;
  focus: string;
  schedule: unknown;
  lifecycle: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  sortOrder: number;
  recommendedTier: TierKey | null;
  coverImageUrl?: string | null;
  coverMediaId?: string | null;
  equipmentSummary?: string | null;
  isFeatured?: boolean;
  categoryIds?: string[];
  deletedAt: string | null;
}

interface ProgramCategoryOption {
  id: string;
  nameVi: string;
  isActive: boolean;
}

interface CatalogExerciseOption {
  id: string;
  slug: string;
  nameVi: string;
  restSeconds?: number;
}

const TIER_OPTIONS: { value: TierKey; label: string; badge: string }[] = [
  { value: '', label: 'Không gán gợi ý tự động', badge: '' },
  { value: 'home_no_equip', label: 'Mới bắt đầu / Tập tại nhà không tạ', badge: 'Gợi ý: Tại nhà / Mới bắt đầu' },
  { value: 'full_body', label: 'Tập nhẹ (1–3 buổi / tuần)', badge: 'Gợi ý: 1–3 buổi/tuần' },
  { value: 'upper_lower', label: 'Tập đều đặn (3–5 buổi / tuần)', badge: 'Gợi ý: 3–5 buổi/tuần' },
  { value: 'push_pull_legs', label: 'Cường độ cao (5–6 buổi / tuần)', badge: 'Gợi ý: 5–6 buổi/tuần' },
];

const WEEK_SHELL: ScheduleDay[] = [
  { dayIndex: 0, shortLabel: 'T2', fullLabel: 'Thứ Hai', weekday: 1, title: 'Nghỉ', durationMin: 0, isRest: true, exercises: [] },
  { dayIndex: 1, shortLabel: 'T3', fullLabel: 'Thứ Ba', weekday: 2, title: 'Nghỉ', durationMin: 0, isRest: true, exercises: [] },
  { dayIndex: 2, shortLabel: 'T4', fullLabel: 'Thứ Tư', weekday: 3, title: 'Nghỉ', durationMin: 0, isRest: true, exercises: [] },
  { dayIndex: 3, shortLabel: 'T5', fullLabel: 'Thứ Năm', weekday: 4, title: 'Nghỉ', durationMin: 0, isRest: true, exercises: [] },
  { dayIndex: 4, shortLabel: 'T6', fullLabel: 'Thứ Sáu', weekday: 5, title: 'Nghỉ', durationMin: 0, isRest: true, exercises: [] },
  { dayIndex: 5, shortLabel: 'T7', fullLabel: 'Thứ Bảy', weekday: 6, title: 'Nghỉ', durationMin: 0, isRest: true, exercises: [] },
  { dayIndex: 6, shortLabel: 'CN', fullLabel: 'Chủ Nhật', weekday: 7, title: 'Nghỉ', durationMin: 0, isRest: true, exercises: [] },
];

function slugifyId(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
}

function normalizeSchedule(raw: unknown): ScheduleDay[] {
  const arr = Array.isArray(raw) ? raw : [];
  return WEEK_SHELL.map((shell, idx) => {
    const d = (arr[idx] && typeof arr[idx] === 'object' ? arr[idx] : {}) as Record<string, unknown>;
    const rawEx = Array.isArray(d.exercises) ? d.exercises : [];
    const exercises: ScheduleExercise[] = rawEx
      .filter((e): e is Record<string, unknown> => Boolean(e && typeof e === 'object'))
      .map(e => ({
        exerciseId: String(e.exerciseId ?? ''),
        slug: String(e.slug ?? ''),
        nameVi: String(e.nameVi ?? ''),
        sets: Math.max(1, Math.min(20, Number(e.sets) || 3)),
        targetReps: typeof e.targetReps === 'number' && e.targetReps > 0 ? e.targetReps : undefined,
        targetDurationSeconds:
          typeof e.targetDurationSeconds === 'number' && e.targetDurationSeconds > 0
            ? e.targetDurationSeconds
            : undefined,
        restSeconds: Math.max(0, Math.min(600, Number(e.restSeconds) || 60)),
      }))
      .filter(e => e.exerciseId.length > 0);
    return {
      ...shell,
      title: typeof d.title === 'string' && d.title ? d.title : shell.title,
      durationMin: Number(d.durationMin) || (exercises.length ? 45 : 0),
      isRest: typeof d.isRest === 'boolean' ? d.isRest : exercises.length === 0,
      exercises,
    };
  });
}

export function TemplatesManager() {
  const [items, setItems] = React.useState<ProgramTemplate[]>([]);
  const [categories, setCategories] = React.useState<ProgramCategoryOption[]>([]);
  const [exercises, setExercises] = React.useState<CatalogExerciseOption[]>([]);
  const [includeDeleted, setIncludeDeleted] = React.useState(false);
  const [query, setQuery] = React.useState('');
  const [levelFilter, setLevelFilter] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState('');
  const [sort, setSort] = React.useState<{ key: 'order' | 'title' | 'days'; desc: boolean }>({ key: 'order', desc: false });
  const [page, setPage] = React.useState(0);
  const [pageSize, setPageSize] = React.useState(10);
  const [loading, setLoading] = React.useState(true);
  const [message, setMessage] = React.useState<{ ok: boolean; text: string } | null>(null);
  const [editing, setEditing] = React.useState<ProgramTemplate | null>(null);
  const [showCreate, setShowCreate] = React.useState(false);
  const [idTouched, setIdTouched] = React.useState(false);

  const [form, setForm] = React.useState({
    id: '',
    title: '',
    subtitle: '',
    level: 'Trung bình',
    daysPerWeek: 3,
    durationWeeks: 6,
    focus: 'Toàn thân',
    lifecycle: 'PUBLISHED' as ProgramTemplate['lifecycle'],
    sortOrder: 10,
    recommendedTier: '' as TierKey,
    coverImageUrl: '',
    coverMediaId: '',
    equipmentSummary: 'Phòng gym',
    isFeatured: false,
    categoryIds: [] as string[],
  });
  const [schedule, setSchedule] = React.useState<ScheduleDay[]>(() => normalizeSchedule([]));
  const [activeDayIdx, setActiveDayIdx] = React.useState<number>(0);

  const [exFilter, setExFilter] = React.useState('');
  const [pickExId, setPickExId] = React.useState('');
  const [pickSets, setPickSets] = React.useState(3);
  const [pickMode, setPickMode] = React.useState<'reps' | 'seconds'>('reps');
  const [pickVal, setPickVal] = React.useState(12);
  const [pickRest, setPickRest] = React.useState(60);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const [tplRes, exRes, catRes] = await Promise.all([
        fetch('/api/v1/admin/program-templates' + (includeDeleted ? '?includeDeleted=true' : ''), {
          credentials: 'same-origin',
          cache: 'no-store',
        }),
        fetch('/api/v1/exercises?limit=100&sort=name', { credentials: 'same-origin', cache: 'no-store' }),
        fetch('/api/v1/admin/program-categories', { credentials: 'same-origin', cache: 'no-store' }),
      ]);
      if (tplRes.ok) setItems((await tplRes.json()).items ?? []);
      if (exRes.ok) setExercises((await exRes.json()).items ?? []);
      if (catRes.ok) setCategories((await catRes.json()).items ?? []);
    } finally {
      setLoading(false);
    }
  }, [includeDeleted]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const appliedQueryRef = React.useRef(false);
  React.useEffect(() => {
    if (appliedQueryRef.current || loading || items.length === 0) return;
    if (typeof window === 'undefined') return;
    const sp = new URLSearchParams(window.location.search);
    const editId = sp.get('edit');
    const catId = sp.get('category');
    if (editId) {
      const target = items.find(i => i.id === editId);
      if (target) {
        appliedQueryRef.current = true;
        openEdit(target);
      }
    } else if (catId) {
      appliedQueryRef.current = true;
      openCreate(catId);
    }
  });

  function openCreate(preselectCatId?: string) {
    setEditing(null);
    setIdTouched(false);
    setMessage(null);
    setForm({
      id: '',
      title: '',
      subtitle: '',
      level: 'Trung bình',
      daysPerWeek: 3,
      durationWeeks: 6,
      focus: 'Toàn thân',
      lifecycle: 'PUBLISHED',
      sortOrder: items.length + 1,
      recommendedTier: '',
      coverImageUrl: '',
      coverMediaId: '',
      equipmentSummary: 'Phòng gym',
      isFeatured: false,
      categoryIds: preselectCatId ? [preselectCatId] : [],
    });
    setSchedule(normalizeSchedule([]));
    setActiveDayIdx(0);
    setPickExId('');
    setExFilter('');
    setShowCreate(true);
  }

  // A link such as /admin/lo-trinh-mau?sua=<id> opens that template once the list has loaded.
  const opened = React.useRef(false);
  React.useEffect(() => {
    if (opened.current || loading || !items.length) return;
    const wanted = new URLSearchParams(window.location.search).get('sua');
    opened.current = true;
    const found = wanted ? items.find(item => item.id === wanted) : undefined;
    if (found) openEdit(found);
  });

  function openEdit(item: ProgramTemplate) {
    setShowCreate(false);
    setEditing(item);
    setIdTouched(true);
    setMessage(null);
    setForm({
      id: item.id,
      title: item.title,
      subtitle: item.subtitle,
      level: item.level,
      daysPerWeek: item.daysPerWeek,
      durationWeeks: item.durationWeeks,
      focus: item.focus,
      lifecycle: item.lifecycle,
      sortOrder: item.sortOrder,
      recommendedTier: (item.recommendedTier as TierKey) ?? '',
      coverImageUrl: item.coverImageUrl ?? '',
      coverMediaId: item.coverMediaId ?? '',
      equipmentSummary: item.equipmentSummary ?? 'Phòng gym',
      isFeatured: Boolean(item.isFeatured),
      categoryIds: Array.isArray(item.categoryIds) ? item.categoryIds : [],
    });
    setSchedule(normalizeSchedule(item.schedule));
    setActiveDayIdx(0);
    setPickExId('');
    setExFilter('');
  }

  function updateScheduleDay(idx: number, updater: (d: ScheduleDay) => ScheduleDay) {
    setSchedule(prev => prev.map((d, i) => (i === idx ? updater(d) : d)));
  }

  function addExerciseToDay() {
    if (!pickExId) {
      setMessage({ ok: false, text: 'Vui lòng chọn một bài tập từ danh sách trước khi bấm Thêm bài.' });
      return;
    }
    const found = exercises.find(e => e.id === pickExId);
    if (!found) return;
    setMessage(null);
    updateScheduleDay(activeDayIdx, d => ({
      ...d,
      isRest: false,
      title: d.isRest ? `Buổi tập ${d.fullLabel}` : d.title,
      durationMin: d.durationMin > 0 ? d.durationMin : 45,
      exercises: [
        ...d.exercises,
        {
          exerciseId: found.id,
          slug: found.slug,
          nameVi: found.nameVi,
          sets: Math.max(1, Math.min(20, pickSets)),
          ...(pickMode === 'seconds'
            ? { targetDurationSeconds: Math.max(5, Math.min(3600, pickVal)) }
            : { targetReps: Math.max(1, Math.min(200, pickVal)) }),
          restSeconds: Math.max(0, Math.min(600, pickRest)),
        },
      ],
    }));
    setPickExId('');
    setExFilter('');
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    const isEdit = Boolean(editing);
    const url = isEdit ? `/api/v1/admin/program-templates/${editing!.id}` : '/api/v1/admin/program-templates';
    const activeTrainingDays = schedule.filter(d => !d.isRest && d.exercises.length > 0).length;
    const res = await fetch(url, {
      method: isEdit ? 'PATCH' : 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json', 'x-smartgym-csrf': '1' },
      body: JSON.stringify({
        ...form,
        recommendedTier: form.recommendedTier || null,
        daysPerWeek: activeTrainingDays > 0 ? activeTrainingDays : form.daysPerWeek,
        schedule,
        ...(isEdit ? { expectedUpdatedAt: (editing as { updatedAt?: string }).updatedAt } : {}),
      }),
    });
    if (!res.ok) {
      const code = await res.json().then((body: { code?: string }) => body?.code).catch(() => undefined);
      const reasons: Record<string, string> = {
        VERSION_CONFLICT: 'Lộ trình này vừa được người khác sửa. Đóng hộp thoại, tải lại trang rồi sửa lại.',
        COVER_MEDIA_NOT_PUBLISHED: 'Ảnh bìa đã bị gỡ hoặc chưa công khai. Hãy chọn lại ảnh khác hoặc bỏ ảnh bìa.',
        EXERCISE_UNAVAILABLE: 'Lịch có bài tập đã bị gỡ khỏi thư viện. Hãy thay bài khác rồi lưu lại.',
      };
      setMessage({
        ok: false,
        text: (code && reasons[code]) || (res.status === 409 ? 'Mã lộ trình này đã tồn tại hoặc vừa có người sửa. Đổi mã định danh hoặc tải lại trang.' : 'Không thể lưu lộ trình mẫu. Kiểm tra lại tên lộ trình, mã định danh hoặc bài tập trong lịch.'),
      });
      return;
    }
    setMessage({
      ok: true,
      text: isEdit ? 'Đã lưu thay đổi lộ trình mẫu.' : 'Đã tạo lộ trình mẫu mới.',
    });
    setEditing(null);
    setShowCreate(false);
    await load();
  }

  async function remove(id: string) {
    const ok = await confirmDialog({
      title: `Xóa lộ trình mẫu “${id}”?`,
      description: 'Lộ trình mẫu sẽ được chuyển vào thùng rác.',
      confirmLabel: 'Xóa',
      cancelLabel: 'Hủy',
      variant: 'destructive',
    });
    if (!ok) return;
    const res = await fetch(`/api/v1/admin/program-templates/${id}`, {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: { 'x-smartgym-csrf': '1' },
    });
    if (!res.ok) {
      setMessage({ ok: false, text: `Không thể xóa lộ trình ${id}.` });
      return;
    }
    setMessage({ ok: true, text: `Đã chuyển lộ trình "${id}" vào thùng rác.` });
    await load();
  }

  async function restore(id: string) {
    const res = await fetch(`/api/v1/admin/program-templates/${id}/restore`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'x-smartgym-csrf': '1' },
    });
    if (!res.ok) {
      setMessage({ ok: false, text: `Không thể khôi phục lộ trình ${id}.` });
      return;
    }
    setMessage({ ok: true, text: `Đã khôi phục lộ trình "${id}".` });
    await load();
  }

  // The API returns every template at once, so search, sort and paging happen here.
  const needle = query.trim().toLowerCase();
  const matched = items.filter(item =>
    (!needle || item.title.toLowerCase().includes(needle) || item.id.includes(needle)) &&
    (!levelFilter || item.level === levelFilter) &&
    (!statusFilter || item.lifecycle === statusFilter));
  const sorted = sort.key === 'order' ? matched : [...matched].sort((a, b) =>
    (sort.key === 'title' ? a.title.localeCompare(b.title, 'vi') : a.daysPerWeek - b.daysPerWeek) * (sort.desc ? -1 : 1));
  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const current = Math.min(page, totalPages - 1);
  const visible = sorted.slice(current * pageSize, (current + 1) * pageSize);
  const sortButton = (key: 'title' | 'days', label: string) => (
    <button type="button" className="inline-flex items-center gap-1 font-semibold uppercase hover:text-foreground"
      onClick={() => setSort(sort.key !== key ? { key, desc: false } : sort.desc ? { key: 'order', desc: false } : { key, desc: true })}>
      {label} <span aria-hidden="true">{sort.key !== key ? '↕' : sort.desc ? '↓' : '↑'}</span>
    </button>
  );

  const activeDay = schedule[activeDayIdx] ?? schedule[0];
  const filteredExercises = exercises.filter(
    ex =>
      !exFilter.trim() ||
      ex.nameVi.toLowerCase().includes(exFilter.trim().toLowerCase()) ||
      ex.id.includes(exFilter.trim().toLowerCase()),
  );

  return (
    <div className="space-y-5">
      {message && (
        <div
          role="status"
          className={cn(
            'flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs font-medium',
            message.ok
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-destructive/30 bg-destructive/10 text-destructive',
          )}
        >
          <span>{message.text}</span>
          <button type="button" onClick={() => setMessage(null)} className="opacity-70 hover:opacity-100">
            <X className="size-3.5" />
          </button>
        </div>
      )}

      {/* EDITOR FORM */}
      {(showCreate || editing) && (
        <Dialog open onOpenChange={open => { if (!open) { setShowCreate(false); setEditing(null); } }}>
        <DialogContent className="cms-surface block max-w-5xl rounded-xl p-0 text-foreground sm:p-0" aria-describedby={undefined}
          onInteractOutside={event => event.preventDefault()}>
        <form onSubmit={save}>
          <div className="flex items-center justify-between border-b border-border bg-muted/40 px-5 py-3.5">
            <div>
              <DialogTitle className="text-sm font-bold">
                {editing ? `Chỉnh sửa: ${editing.title}` : 'Tạo lộ trình tập mẫu mới'}
              </DialogTitle>
              <p className="text-[12px] text-muted-foreground">
                Điền thông tin tổng quan bên dưới rồi thiết kế bài tập cho từng ngày trong tuần.
              </p>
            </div>
          </div>

          <div className="space-y-6 p-5">
            {/* SECTION 1: METADATA */}
            <div className="space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                1. Thông tin chung
              </h3>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <label className="space-y-1.5 sm:col-span-2">
                  <span className="block text-xs font-semibold text-foreground">Tên lộ trình *</span>
                  <input
                    type="text"
                    required
                    value={form.title}
                    onChange={e => {
                      const val = e.target.value;
                      setForm(prev => ({
                        ...prev,
                        title: val,
                        id: !editing && !idTouched ? slugifyId(val) : prev.id,
                      }));
                    }}
                    placeholder="Ví dụ: Lộ trình Tăng sức mạnh 5×5"
                    className={cmsInput}
                  />
                </label>

                <label className="space-y-1.5">
                  <span className="block text-xs font-semibold text-foreground">Mã định danh *</span>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editing)}
                    value={form.id}
                    onChange={e => {
                      setIdTouched(true);
                      setForm({ ...form, id: e.target.value });
                    }}
                    placeholder="vd: strength_5x5"
                    className={cmsInput + ' font-mono disabled:opacity-60'}
                  />
                </label>

                <label className="space-y-1.5">
                  <span className="block text-xs font-semibold text-foreground">Trạng thái</span>
                  <select
                    value={form.lifecycle}
                    onChange={e => setForm({ ...form, lifecycle: e.target.value as ProgramTemplate['lifecycle'] })}
                    className={cmsInput}
                  >
                    <option value="PUBLISHED">Công khai</option>
                    <option value="DRAFT">Bản nháp</option>
                    <option value="ARCHIVED">Lưu trữ</option>
                  </select>
                </label>

                <label className="space-y-1.5 sm:col-span-2">
                  <span className="block text-xs font-semibold text-foreground">Mô tả ngắn</span>
                  <input
                    type="text"
                    value={form.subtitle}
                    onChange={e => setForm({ ...form, subtitle: e.target.value })}
                    placeholder="Mô tả đối tượng phù hợp và lợi ích chính..."
                    className={cmsInput}
                  />
                </label>

                <label className="space-y-1.5">
                  <span className="block text-xs font-semibold text-foreground">Cấp độ</span>
                  <select
                    value={form.level}
                    onChange={e => setForm({ ...form, level: e.target.value })}
                    className={cmsInput}
                  >
                    <option value="Người mới">Người mới</option>
                    <option value="Trung bình">Trung bình</option>
                    <option value="Nâng cao">Nâng cao</option>
                    <option value="Mọi cấp độ">Mọi cấp độ</option>
                  </select>
                </label>

                <label className="space-y-1.5">
                  <span className="block text-xs font-semibold text-foreground">Mục tiêu chính</span>
                  <input
                    type="text"
                    value={form.focus}
                    onChange={e => setForm({ ...form, focus: e.target.value })}
                    placeholder="Toàn thân, Giảm mỡ..."
                    className={cmsInput}
                  />
                </label>

                <div className="grid grid-cols-3 gap-2.5 sm:col-span-2">
                  <label className="space-y-1.5">
                    <span className="block text-xs font-semibold text-foreground">Buổi / tuần</span>
                    <input
                      type="number"
                      min={1}
                      max={7}
                      value={form.daysPerWeek}
                      onChange={e => setForm({ ...form, daysPerWeek: Number(e.target.value) })}
                      className={cmsInput + ' font-mono'}
                    />
                  </label>
                  <label className="space-y-1.5">
                    <span className="block text-xs font-semibold text-foreground">Số tuần</span>
                    <input
                      type="number"
                      min={1}
                      max={52}
                      value={form.durationWeeks}
                      onChange={e => setForm({ ...form, durationWeeks: Number(e.target.value) })}
                      className={cmsInput + ' font-mono'}
                    />
                  </label>
                  <label className="space-y-1.5">
                    <span className="block text-xs font-semibold text-foreground">Thứ tự</span>
                    <input
                      type="number"
                      value={form.sortOrder}
                      onChange={e => setForm({ ...form, sortOrder: Number(e.target.value) })}
                      className={cmsInput + ' font-mono'}
                    />
                  </label>
                </div>

                <label className="space-y-1.5 sm:col-span-2">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <Sparkles className="size-3.5 text-amber-500" />
                    <span>Gán vào gợi ý tự động cho người mới</span>
                  </span>
                  <select
                    value={form.recommendedTier}
                    onChange={e => setForm({ ...form, recommendedTier: e.target.value as TierKey })}
                    className={cmsInput}
                  >
                    {TIER_OPTIONS.map(opt => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1.5">
                  <span className="block text-xs font-semibold text-foreground">Thiết bị</span>
                  <input
                    type="text"
                    value={form.equipmentSummary}
                    onChange={e => setForm({ ...form, equipmentSummary: e.target.value })}
                    placeholder="VD: Phòng gym đầy đủ / Không cần tạ"
                    className={cmsInput}
                  />
                </label>

                <CoverPicker mediaId={form.coverMediaId} legacyUrl={form.coverImageUrl}
                  onChange={id => setForm({ ...form, coverMediaId: id, coverImageUrl: '' })} />

                <div className="space-y-2 sm:col-span-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-foreground">Thuộc danh mục (Mục)</span>
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-foreground">
                      <input
                        type="checkbox"
                        checked={form.isFeatured}
                        onChange={e => setForm({ ...form, isFeatured: e.target.checked })}
                        className="size-3.5 accent-primary"
                      />
                      <span>Đánh dấu Nổi bật</span>
                    </label>
                  </div>
                  {categories.length === 0 ? (
                    <p className="text-[12px] text-muted-foreground">
                      Chưa có danh mục. Hãy tạo ở mục Chương trình → Danh mục (Mục).
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {categories.map(cat => {
                        const checked = form.categoryIds.includes(cat.id);
                        return (
                          <label
                            key={cat.id}
                            className={cn(
                              'inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors',
                              checked
                                ? 'border-primary bg-primary/10 text-primary'
                                : 'border-border bg-background text-muted-foreground hover:text-foreground',
                            )}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={e => {
                                setForm(prev => ({
                                  ...prev,
                                  categoryIds: e.target.checked
                                    ? [...prev.categoryIds, cat.id]
                                    : prev.categoryIds.filter(c => c !== cat.id),
                                }));
                              }}
                              className="size-3.5 accent-primary"
                            />
                            <span>{cat.nameVi}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* SECTION 2: 7-DAY SCHEDULE BUILDER */}
            <div className="space-y-4 border-t border-border pt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  <CalendarDays className="size-4 text-primary" />
                  <span>2. Lịch tập chi tiết 7 ngày</span>
                </h3>
                <span className="rounded-md bg-muted px-2.5 py-1 font-mono text-[12px] font-semibold text-foreground">
                  {schedule.filter(d => !d.isRest && d.exercises.length > 0).length} buổi tập / tuần
                </span>
              </div>

              {/* 7-day pill tabs */}
              <div className="grid grid-cols-7 gap-1.5">
                {schedule.map((d, idx) => {
                  const selected = activeDayIdx === idx;
                  const hasEx = !d.isRest && d.exercises.length > 0;
                  return (
                    <button
                      key={d.shortLabel}
                      type="button"
                      onClick={() => setActiveDayIdx(idx)}
                      className={cn(
                        'flex cursor-pointer flex-col items-center rounded-lg border px-2 py-2 text-center transition-all',
                        selected
                          ? 'border-primary bg-primary text-primary-foreground shadow-xs'
                          : hasEx
                            ? 'border-border bg-background text-foreground hover:border-primary/50'
                            : 'border-border/60 bg-muted/30 text-muted-foreground hover:text-foreground',
                      )}
                    >
                      <span className="text-xs font-bold">{d.shortLabel}</span>
                      <span className="mt-0.5 text-[12px] opacity-85">
                        {d.isRest ? 'Nghỉ' : `${d.exercises.length} bài`}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Active day editor box */}
              {activeDay && (
                <div className="space-y-4 rounded-xl border border-border bg-muted/20 p-4">
                  <div className="grid gap-3 sm:grid-cols-[1fr_130px_130px] sm:items-end">
                    <label className="space-y-1">
                      <span className="block text-[12px] font-semibold text-muted-foreground">
                        Tên buổi tập ({activeDay.fullLabel})
                      </span>
                      <input
                        type="text"
                        value={activeDay.title}
                        onChange={e => updateScheduleDay(activeDayIdx, d => ({ ...d, title: e.target.value }))}
                        placeholder={`Buổi tập ${activeDay.fullLabel}`}
                        className={cmsInput}
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="block text-[12px] font-semibold text-muted-foreground">Thời lượng (phút)</span>
                      <input
                        type="number"
                        min={0}
                        max={240}
                        value={activeDay.durationMin}
                        onChange={e =>
                          updateScheduleDay(activeDayIdx, d => ({ ...d, durationMin: Number(e.target.value) }))
                        }
                        className={cmsInput + ' font-mono'}
                      />
                    </label>
                    <label className="flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground">
                      <input
                        type="checkbox"
                        checked={activeDay.isRest}
                        onChange={e =>
                          updateScheduleDay(activeDayIdx, d => ({
                            ...d,
                            isRest: e.target.checked,
                            exercises: e.target.checked ? [] : d.exercises,
                          }))
                        }
                        className="size-3.5 accent-primary"
                      />
                      <span>Ngày nghỉ</span>
                    </label>
                  </div>

                  {/* Exercise list in active day */}
                  {activeDay.exercises.length > 0 ? (
                    <div className="overflow-hidden rounded-lg border border-border bg-background">
                      <div className="divide-y divide-border">
                        {activeDay.exercises.map((ex, exIdx) => (
                          <div
                            key={`${ex.exerciseId}-${exIdx}`}
                            className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                          >
                            <div className="min-w-0">
                              <span className="font-semibold text-foreground">
                                {exIdx + 1}. {ex.nameVi}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 font-mono text-[12px] text-muted-foreground">
                              <label className="inline-flex items-center gap-1">
                                <span>Hiệp:</span>
                                <input
                                  type="number"
                                  min={1}
                                  max={20}
                                  value={ex.sets}
                                  onChange={e =>
                                    updateScheduleDay(activeDayIdx, d => ({
                                      ...d,
                                      exercises: d.exercises.map((item, i) =>
                                        i === exIdx
                                          ? { ...item, sets: Math.max(1, Math.min(20, Number(e.target.value) || 1)) }
                                          : item,
                                      ),
                                    }))
                                  }
                                  className="h-7 w-12 rounded border border-border bg-muted/40 px-1.5 text-center text-foreground"
                                />
                              </label>
                              <label className="inline-flex items-center gap-1">
                                <span>{ex.targetDurationSeconds ? 'Giây:' : 'Lần:'}</span>
                                <input
                                  type="number"
                                  min={1}
                                  max={600}
                                  value={ex.targetDurationSeconds ?? ex.targetReps ?? 10}
                                  onChange={e =>
                                    updateScheduleDay(activeDayIdx, d => ({
                                      ...d,
                                      exercises: d.exercises.map((item, i) => {
                                        if (i !== exIdx) return item;
                                        const v = Math.max(1, Math.min(600, Number(e.target.value) || 1));
                                        return item.targetDurationSeconds
                                          ? { ...item, targetDurationSeconds: v }
                                          : { ...item, targetReps: v };
                                      }),
                                    }))
                                  }
                                  className="h-7 w-14 rounded border border-border bg-muted/40 px-1.5 text-center text-foreground"
                                />
                              </label>
                              <label className="inline-flex items-center gap-1">
                                <span>Nghỉ(s):</span>
                                <input
                                  type="number"
                                  min={0}
                                  max={600}
                                  value={ex.restSeconds}
                                  onChange={e =>
                                    updateScheduleDay(activeDayIdx, d => ({
                                      ...d,
                                      exercises: d.exercises.map((item, i) =>
                                        i === exIdx
                                          ? { ...item, restSeconds: Math.max(0, Math.min(600, Number(e.target.value) || 0)) }
                                          : item,
                                      ),
                                    }))
                                  }
                                  className="h-7 w-14 rounded border border-border bg-muted/40 px-1.5 text-center text-foreground"
                                />
                              </label>
                              <button
                                type="button"
                                onClick={() =>
                                  updateScheduleDay(activeDayIdx, d => ({
                                    ...d,
                                    exercises: d.exercises.filter((_, i) => i !== exIdx),
                                  }))
                                }
                                aria-label={`Xóa ${ex.nameVi}`}
                                className="ml-1 inline-flex h-7 w-7 items-center justify-center rounded text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                              >
                                <Trash2 className="size-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <p className="rounded-lg border border-dashed border-border bg-background/60 py-5 text-center text-xs text-muted-foreground">
                      {activeDay.isRest
                        ? `${activeDay.fullLabel} đang đặt là ngày nghỉ. Chọn bài tập bên dưới để chuyển thành buổi tập.`
                        : `Chưa có bài tập nào cho ${activeDay.fullLabel}.`}
                    </p>
                  )}

                  {/* Add exercise bar with clear labels */}
                  <div className="rounded-lg border border-border bg-background p-3">
                    <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-[180px_1fr_76px_135px_84px_auto] lg:items-end">
                      <label className="space-y-1">
                        <span className="block text-[12px] font-medium text-muted-foreground">Tìm bài tập</span>
                        <div className="relative">
                          <Search className="pointer-events-none absolute top-2.5 left-2.5 size-3.5 text-muted-foreground" />
                          <input
                            type="text"
                            value={exFilter}
                            onChange={e => setExFilter(e.target.value)}
                            placeholder="Gõ tên bài..."
                            className={cmsInput + ' pl-8'}
                          />
                        </div>
                      </label>

                      <label className="space-y-1">
                        <span className="block text-[12px] font-medium text-muted-foreground">Chọn từ thư viện</span>
                        <select
                          value={pickExId}
                          onChange={e => setPickExId(e.target.value)}
                          className={cmsInput}
                        >
                          <option value="">-- Chọn bài tập --</option>
                          {filteredExercises.map(ex => (
                            <option key={ex.id} value={ex.id}>
                              {ex.nameVi}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="space-y-1">
                        <span className="block text-[12px] font-medium text-muted-foreground">Số hiệp</span>
                        <input
                          type="number"
                          min={1}
                          max={20}
                          value={pickSets}
                          onChange={e => setPickSets(Number(e.target.value))}
                          className={cmsInput + ' font-mono'}
                        />
                      </label>

                      <div className="space-y-1">
                        <span className="block text-[12px] font-medium text-muted-foreground">Mục tiêu</span>
                        <div className="flex h-9 overflow-hidden rounded-lg border border-border bg-background">
                          <input
                            type="number"
                            min={1}
                            max={600}
                            value={pickVal}
                            onChange={e => setPickVal(Number(e.target.value))}
                            className="w-14 bg-transparent px-2 font-mono text-xs focus:outline-none"
                          />
                          <select
                            value={pickMode}
                            onChange={e => setPickMode(e.target.value as 'reps' | 'seconds')}
                            className="flex-1 border-l border-border bg-muted/40 px-1.5 text-xs focus:outline-none"
                          >
                            <option value="reps">lần</option>
                            <option value="seconds">giây</option>
                          </select>
                        </div>
                      </div>

                      <label className="space-y-1">
                        <span className="block text-[12px] font-medium text-muted-foreground">Nghỉ (s)</span>
                        <input
                          type="number"
                          min={0}
                          max={600}
                          value={pickRest}
                          onChange={e => setPickRest(Number(e.target.value))}
                          className={cmsInput + ' font-mono'}
                        />
                      </label>

                      <button
                        type="button"
                        disabled={!pickExId}
                        onClick={addExerciseToDay}
                        className="inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Plus className="size-3.5" />
                        <span>Thêm bài</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-border bg-muted/30 px-5 py-3.5">
            <button
              type="button"
              onClick={() => {
                setShowCreate(false);
                setEditing(null);
              }}
              className="h-9 cursor-pointer rounded-lg border border-border bg-background px-4 text-xs font-semibold text-foreground hover:bg-muted"
            >
              Hủy
            </button>
            {message && !message.ok && <p role="alert" className="mr-auto text-xs text-destructive">{message.text}</p>}
            <button type="submit" className={cmsAction}>
              <span>{editing ? 'Lưu thay đổi' : 'Tạo lộ trình mẫu'}</span>
            </button>
          </div>
        </form>
        </DialogContent>
        </Dialog>
      )}

      {/* LIST TABLE */}
      <div className={cmsPanel + ' overflow-hidden'}>
        <div className={cmsToolbar}>
          <h2 className="mr-auto text-sm font-semibold">Danh sách lộ trình</h2>
          <input type="search" aria-label="Tìm lộ trình" placeholder="Tìm tên hoặc mã..." value={query}
            onChange={e => { setQuery(e.target.value); setPage(0); }} className="h-9 w-56 rounded-md border border-border bg-background px-3 text-sm" />
          <select aria-label="Lọc theo cấp độ" value={levelFilter} onChange={e => { setLevelFilter(e.target.value); setPage(0); }} className="h-9 rounded-md border border-border bg-background px-2 text-sm">
            <option value="">Mọi cấp độ</option>
            {[...new Set(items.map(item => item.level))].map(level => <option key={level} value={level}>{level}</option>)}
          </select>
          <select aria-label="Lọc theo trạng thái" value={statusFilter} onChange={e => { setStatusFilter(e.target.value); setPage(0); }} className="h-9 rounded-md border border-border bg-background px-2 text-sm">
            <option value="">Mọi trạng thái</option>
            <option value="PUBLISHED">Công khai</option>
            <option value="DRAFT">Bản nháp</option>
            <option value="ARCHIVED">Lưu trữ</option>
          </select>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
            <input type="checkbox" checked={includeDeleted} onChange={e => setIncludeDeleted(e.target.checked)} className="size-3.5 accent-primary" />
            <span>Hiển thị lộ trình đã xóa</span>
          </label>
          <button type="button" onClick={() => openCreate()} className={cmsAction}>
            <Plus className="size-4" />
            <span>Thêm lộ trình mẫu</span>
          </button>
        </div>
        <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className={cmsTableHead}>
            <tr>
              <th className="px-4 py-3">{sortButton('title', 'Lộ trình')}</th>
              <th className="px-4 py-3">Cấp độ &amp; Mục tiêu</th>
              <th className="px-4 py-3">{sortButton('days', 'Lịch tuần')}</th>
              <th className="px-4 py-3">Trạng thái</th>
              <th className="px-4 py-3 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-xs text-muted-foreground">
                  Đang tải danh sách lộ trình mẫu...
                </td>
              </tr>
            ) : visible.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-xs text-muted-foreground">
                  Không có lộ trình phù hợp.
                </td>
              </tr>
            ) : (
              visible.map(item => {
                const days = normalizeSchedule(item.schedule);
                const exCount = days.reduce((s, d) => s + d.exercises.length, 0);
                const tierOpt = TIER_OPTIONS.find(t => t.value && t.value === (item.recommendedTier ?? ''));
                return (
                  <tr
                    key={item.id}
                    className={cn(
                      'transition-colors hover:bg-muted/30',
                      item.deletedAt && 'bg-muted/30 opacity-60',
                    )}
                  >
                    <td className="px-4 py-2">
                      <p className="font-semibold text-foreground">{item.title}</p>
                      <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">{item.subtitle}</p>
                      {tierOpt && (
                        <span className="mt-1.5 inline-flex items-center gap-1 rounded-md border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-[12px] font-medium text-amber-700 dark:text-amber-300">
                          <Sparkles className="size-3" />
                          {tierOpt.badge}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2 text-xs">
                      <span className="inline-block rounded-md border border-border bg-muted/50 px-2 py-0.5 font-medium text-foreground">
                        {item.level}
                      </span>
                      <p className="mt-1 text-muted-foreground">{item.focus}</p>
                    </td>
                    <td className="px-4 py-2 text-xs">
                      <span className="font-mono font-semibold text-foreground">
                        {item.daysPerWeek} buổi/tuần · {item.durationWeeks} tuần
                      </span>
                      <p className="mt-0.5 text-muted-foreground">{exCount} bài tập</p>
                    </td>
                    <td className="px-4 py-2 text-xs">
                      {item.deletedAt ? (
                        <span className="inline-block rounded-full bg-destructive/15 px-2.5 py-0.5 text-[12px] font-semibold text-destructive">
                          Đã xóa
                        </span>
                      ) : item.lifecycle === 'PUBLISHED' ? (
                        <span className="inline-block rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[12px] font-semibold text-emerald-700 dark:text-emerald-300">
                          Công khai
                        </span>
                      ) : item.lifecycle === 'DRAFT' ? (
                        <span className="inline-block rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[12px] font-semibold text-amber-700 dark:text-amber-300">
                          Bản nháp
                        </span>
                      ) : (
                        <span className="inline-block rounded-full bg-muted px-2.5 py-0.5 text-[12px] font-semibold text-muted-foreground">
                          Lưu trữ
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {item.deletedAt ? (
                          <button
                            type="button"
                            onClick={() => void restore(item.id)}
                            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-emerald-500/40 px-2.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/10"
                          >
                            <RotateCcw className="size-3.5" /> Khôi phục
                          </button>
                        ) : (
                          <>
                            {item.lifecycle === 'PUBLISHED' && (
                              <Link
                                href={`/ke-hoach-tap?template=${encodeURIComponent(item.id)}`}
                                target="_blank"
                                className="inline-flex h-8 items-center gap-1 rounded-lg border border-border px-2.5 text-xs font-medium text-muted-foreground no-underline hover:bg-muted hover:text-foreground"
                              >
                                <ExternalLink className="size-3.5" /> Xem
                              </Link>
                            )}
                            <button
                              type="button"
                              onClick={() => openEdit(item)}
                              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-border px-2.5 text-xs font-medium text-foreground hover:bg-muted"
                            >
                              <Pencil className="size-3.5" /> Sửa
                            </button>
                            <DropdownMenu>
                              <DropdownMenuTrigger aria-label={'Thao tác khác với ' + item.title}
                                className="grid size-8 cursor-pointer place-items-center rounded-lg border border-border text-muted-foreground hover:bg-muted">
                                <MoreHorizontal className="size-4" />
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem className="text-destructive" onSelect={() => void remove(item.id)}>
                                  <Trash2 className="size-3.5" /> Xóa lộ trình
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border p-3 text-xs text-muted-foreground">
          <span className="mr-auto">{sorted.length ? `${current * pageSize + 1}–${current * pageSize + visible.length} trên ${sorted.length} lộ trình` : '0 lộ trình'}</span>
          <select aria-label="Số dòng mỗi trang" value={pageSize} onChange={e => { setPageSize(Number(e.target.value)); setPage(0); }} className="h-8 rounded-md border border-border bg-background px-2">
            {[10, 20, 50].map(size => <option key={size} value={size}>{size} / trang</option>)}
          </select>
          <button type="button" disabled={current <= 0} onClick={() => setPage(current - 1)} className="h-8 rounded-md border border-border px-3 hover:bg-accent disabled:opacity-40">Trước</button>
          <span>{current + 1} / {totalPages}</span>
          <button type="button" disabled={current + 1 >= totalPages} onClick={() => setPage(current + 1)} className="h-8 rounded-md border border-border px-3 hover:bg-accent disabled:opacity-40">Sau</button>
        </div>
      </div>
    </div>
  );
}
