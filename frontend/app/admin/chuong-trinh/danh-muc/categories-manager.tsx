'use client';

import * as React from 'react';
import Link from 'next/link';
import { Eye, EyeOff, Loader2, Pencil, Plus, Trash2, X } from 'lucide-react';
import { cmsAction, cmsInput, cmsPanel } from '../../cms-design';
import { confirmDialog } from '../../../../components/ui/confirm-dialog';

type ProgramCategory = {
  id: string;
  nameVi: string;
  descriptionVi: string;
  sortOrder: number;
  isActive: boolean;
  programCount?: number;
  templateIds?: string[];
};

type ProgramOption = {
  id: string;
  title: string;
  level: string;
};

function slugifyId(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/^[^a-z]+/, '')
    .slice(0, 60);
}

export function CategoriesManager() {
  const [items, setItems] = React.useState<ProgramCategory[]>([]);
  const [programs, setPrograms] = React.useState<ProgramOption[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [busy, setBusy] = React.useState(false);
  const [notice, setNotice] = React.useState<{ ok: boolean; text: string } | null>(null);

  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [formId, setFormId] = React.useState('');
  const [nameVi, setNameVi] = React.useState('');
  const [descriptionVi, setDescriptionVi] = React.useState('');
  const [sortOrder, setSortOrder] = React.useState(1);
  const [isActive, setIsActive] = React.useState(true);
  const [templateIds, setTemplateIds] = React.useState<string[]>([]);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const [catRes, tplRes] = await Promise.all([
        fetch('/api/v1/admin/program-categories', {
          credentials: 'same-origin',
          cache: 'no-store',
        }),
        fetch('/api/v1/admin/program-templates', {
          credentials: 'same-origin',
          cache: 'no-store',
        }),
      ]);
      const catData = await catRes.json().catch(() => ({}));
      const tplData = await tplRes.json().catch(() => ({}));
      if (catRes.ok && Array.isArray(catData.items)) {
        setItems(catData.items);
      } else if (!catRes.ok) {
        setNotice({ ok: false, text: `Không tải được danh mục (${catRes.status}).` });
      }
      if (tplRes.ok && Array.isArray(tplData.items)) {
        setPrograms(tplData.items);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  // A new category defaults to the next free position instead of colliding with the first one.
  React.useEffect(() => {
    if (!editingId && !nameVi) setSortOrder(items.length + 1);
  }, [items.length, editingId, nameVi]);

  function resetForm() {
    setEditingId(null);
    setFormId('');
    setNameVi('');
    setDescriptionVi('');
    setSortOrder(items.length + 1);
    setIsActive(true);
    setTemplateIds([]);
  }

  function startEdit(cat: ProgramCategory) {
    setEditingId(cat.id);
    setFormId(cat.id);
    setNameVi(cat.nameVi);
    setDescriptionVi(cat.descriptionVi ?? '');
    setSortOrder(cat.sortOrder ?? 0);
    setIsActive(Boolean(cat.isActive));
    setTemplateIds(Array.isArray(cat.templateIds) ? cat.templateIds : []);
    setNotice(null);
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    const targetId = editingId ?? (formId.trim() || slugifyId(nameVi));
    if (!targetId || !nameVi.trim()) {
      setNotice({ ok: false, text: 'Vui lòng nhập Tên mục và Mã mục hợp lệ (chữ thường, số, gạch dưới).' });
      return;
    }
    setBusy(true);
    try {
      const url = editingId
        ? `/api/v1/admin/program-categories/${encodeURIComponent(editingId)}`
        : '/api/v1/admin/program-categories';
      const res = await fetch(url, {
        method: editingId ? 'PATCH' : 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json', 'x-smartgym-csrf': '1' },
        body: JSON.stringify({
          ...(editingId ? {} : { id: targetId }),
          nameVi: nameVi.trim(),
          descriptionVi: descriptionVi.trim(),
          sortOrder: Number(sortOrder) || 0,
          isActive,
          templateIds,
          ...(editingId ? { expectedUpdatedAt: (items.find(item => item.id === editingId) as { updatedAt?: string } | undefined)?.updatedAt } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 409 && data.code === 'VERSION_CONFLICT') {
          setNotice({ ok: false, text: 'Mục này vừa được người khác sửa. Tải lại trang rồi sửa lại.' });
          return;
        }
        const reasons: Record<string, string> = {
          CATEGORY_EXISTS: 'Mã mục này đã tồn tại. Hãy đổi mã khác.',
          VALIDATION_ERROR: 'Tên hoặc mã mục chưa hợp lệ. Tên tối đa 120 ký tự; mã 2–64 ký tự, bắt đầu bằng chữ cái.',
          EXERCISE_UNAVAILABLE: 'Có chương trình đã bị gỡ khỏi danh sách.',
        };
        setNotice({ ok: false, text: reasons[data.code] ?? data.message ?? `Không thể lưu mục (lỗi ${res.status}).` });
        return;
      }
      setNotice({ ok: true, text: editingId ? `Đã cập nhật mục "${nameVi}".` : `Đã tạo mục "${nameVi}".` });
      resetForm();
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(cat: ProgramCategory) {
    setBusy(true);
    try {
      const res = await fetch(`/api/v1/admin/program-categories/${encodeURIComponent(cat.id)}`, {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json', 'x-smartgym-csrf': '1' },
        body: JSON.stringify({ isActive: !cat.isActive }),
      });
      if (res.ok) {
        await load();
      } else {
        setNotice({ ok: false, text: `Không đổi được trạng thái mục (${res.status}).` });
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(cat: ProgramCategory) {
    const ok = await confirmDialog({
      title: `Xóa danh mục “${cat.nameVi}”?`,
      description: 'Các chương trình bên trong sẽ không bị xóa.',
      confirmLabel: 'Xóa danh mục',
      cancelLabel: 'Hủy',
      variant: 'destructive',
    });
    if (!ok) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/v1/admin/program-categories/${encodeURIComponent(cat.id)}`, {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: { 'x-smartgym-csrf': '1' },
      });
      if (res.ok) {
        setNotice({ ok: true, text: `Đã xóa mục "${cat.nameVi}".` });
        if (editingId === cat.id) resetForm();
        await load();
      } else {
        setNotice({ ok: false, text: `Không thể xóa mục (${res.status}).` });
      }
    } finally {
      setBusy(false);
    }
  }

  async function updateCategoryTemplates(cat: ProgramCategory, nextIds: string[]) {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/v1/admin/program-categories/${encodeURIComponent(cat.id)}`, {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json', 'x-smartgym-csrf': '1' },
        body: JSON.stringify({ templateIds: nextIds }),
      });
      if (res.ok) {
        await load();
      } else {
        setNotice({ ok: false, text: `Không thể cập nhật danh sách chương trình (${res.status}).` });
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {notice && (
        <div
          role="status"
          className={`rounded-lg border px-4 py-3 text-xs font-medium ${
            notice.ok
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-destructive/40 bg-destructive/10 text-destructive'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Form Thêm / Sửa Mục */}
      <form onSubmit={handleSubmit} className={`${cmsPanel} space-y-4 p-5`}>
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-foreground">
            {editingId ? `Đang sửa mục: ${editingId}` : 'Thêm mục mới'}
          </h2>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground"
            >
              <X size={14} /> Hủy sửa
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="space-y-1.5 text-xs font-semibold">
            <span className="block text-muted-foreground">Tên mục *</span>
            <input
              type="text"
              required
              value={nameVi}
              onChange={e => setNameVi(e.target.value)}
              placeholder="VD: Cho người mới bắt đầu"
              maxLength={120}
              className={cmsInput}
            />
          </label>

          <label className="space-y-1.5 text-xs font-semibold">
            <span className="block text-muted-foreground">Mã mục (ID)</span>
            <input
              type="text"
              disabled={Boolean(editingId)}
              value={editingId ?? formId}
              onChange={e => setFormId(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''))}
              placeholder={slugifyId(nameVi) || 'tu_dong_tao'}
              maxLength={64}
              className={`${cmsInput} disabled:opacity-60`}
            />
            <span className="block text-[11px] font-normal text-muted-foreground">
              {editingId ? 'Mã không đổi được sau khi tạo.' : '2–64 ký tự: chữ thường, số, _ hoặc -. Không đổi được sau khi tạo.'}
            </span>
          </label>

          <label className="space-y-1.5 text-xs font-semibold">
            <span className="block text-muted-foreground">Thứ tự hiển thị</span>
            <input
              type="number"
              value={sortOrder}
              onChange={e => setSortOrder(Number(e.target.value))}
              className={cmsInput}
            />
          </label>

          <label className="flex items-end pb-2 text-xs font-semibold">
            <span className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={isActive}
                onChange={e => setIsActive(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              <span>Hiển thị trên trang Kế hoạch tập</span>
            </span>
          </label>
        </div>

        <label className="block space-y-1.5 text-xs font-semibold">
          <span className="block text-muted-foreground">Mô tả ngắn <span className="font-normal">({descriptionVi.length}/300)</span></span>
          <input
            type="text"
            value={descriptionVi}
            onChange={e => setDescriptionVi(e.target.value)}
            placeholder="Mô tả ngắn hiển thị dưới tiêu đề mục trên /ke-hoach-tap..."
            maxLength={300}
            className={cmsInput}
          />
        </label>

        <div className="space-y-2">
          <span className="block text-xs font-semibold text-muted-foreground">
            Các chương trình nằm trong mục này ({templateIds.length} đã chọn)
          </span>
          {programs.length === 0 ? (
            <p className="text-[12px] text-muted-foreground">Chưa có chương trình nào.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {programs.map(p => {
                const checked = templateIds.includes(p.id);
                return (
                  <label
                    key={p.id}
                    className={`inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                      checked
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border bg-background text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={e => {
                        setTemplateIds(prev =>
                          e.target.checked ? [...prev, p.id] : prev.filter(id => id !== p.id),
                        );
                      }}
                      className="h-3.5 w-3.5 accent-primary"
                    />
                    <span>{p.title}</span>
                  </label>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex justify-end">
          <button type="submit" disabled={busy} className={cmsAction}>
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
            <span>{editingId ? 'Lưu cập nhật' : 'Thêm mục'}</span>
          </button>
        </div>
      </form>

      {/* Danh sách từng mục & các chương trình bên trong */}
      <div className="space-y-4">
        {loading ? (
          <div className={`${cmsPanel} p-8 text-center text-xs text-muted-foreground`}>
            Đang tải danh mục...
          </div>
        ) : items.length === 0 ? (
          <div className={`${cmsPanel} p-8 text-center text-xs text-muted-foreground`}>
            Chưa có danh mục nào.
          </div>
        ) : (
          items.map(cat => {
            const catTemplateIds = cat.templateIds ?? [];
            const assignedPrograms = catTemplateIds
              .map(tid => programs.find(p => p.id === tid))
              .filter((p): p is ProgramOption => Boolean(p));
            const availableToAdd = programs.filter(p => !catTemplateIds.includes(p.id));

            return (
              <div key={cat.id} className={`${cmsPanel} overflow-hidden`}>
                {/* Header Mục */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 bg-muted/25 px-5 py-3.5">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-muted px-2 py-0.5 font-mono text-[12px] font-bold text-foreground">
                        #{cat.sortOrder}
                      </span>
                      <h3 className="text-sm font-bold text-foreground">{cat.nameVi}</h3>
                      <span className="font-mono text-[12px] text-muted-foreground">({cat.id})</span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void toggleActive(cat)}
                        className={`inline-flex cursor-pointer items-center gap-1 rounded px-2 py-0.5 text-[12px] font-semibold ${
                          cat.isActive
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            : 'bg-muted text-muted-foreground'
                        }`}
                      >
                        {cat.isActive ? <Eye size={12} /> : <EyeOff size={12} />}
                        {cat.isActive ? 'Đang hiện' : 'Đang ẩn'}
                      </button>
                    </div>
                    {cat.descriptionVi && (
                      <p className="text-xs text-muted-foreground">{cat.descriptionVi}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => startEdit(cat)}
                      className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-md border border-border bg-background px-2.5 text-xs font-semibold text-foreground hover:bg-muted"
                    >
                      <Pencil size={12} /> Sửa mục
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDelete(cat)}
                      className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-md border border-border bg-background px-2.5 text-xs font-semibold text-destructive hover:bg-destructive/10"
                    >
                      <Trash2 size={12} /> Xóa mục
                    </button>
                  </div>
                </div>

                {/* Danh sách chương trình trong mục + Thêm/Sửa/Xóa trực tiếp */}
                <div className="space-y-3 p-5">
                  {assignedPrograms.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      Mục này chưa có chương trình nào (sẽ tự ẩn ở trang người dùng cho tới khi có ít nhất 1 chương trình).
                    </p>
                  ) : (
                    <div className="divide-y divide-border/60 rounded-md border border-border">
                      {assignedPrograms.map(prog => (
                        <div
                          key={`${cat.id}-${prog.id}`}
                          className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                        >
                          <div className="min-w-0">
                            <span className="font-semibold text-foreground">{prog.title}</span>
                            <span className="ml-2 rounded bg-muted px-1.5 py-0.5 font-mono text-[12px] text-muted-foreground">
                              {prog.level}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Link
                              href={`/admin/lo-trinh-mau?edit=${encodeURIComponent(prog.id)}`}
                              className="inline-flex h-7 items-center gap-1 rounded border border-border bg-background px-2.5 text-[12px] font-semibold text-foreground no-underline hover:bg-muted"
                            >
                              <Pencil size={11} /> Sửa
                            </Link>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void updateCategoryTemplates(
                                  cat,
                                  catTemplateIds.filter(id => id !== prog.id),
                                )
                              }
                              className="inline-flex h-7 cursor-pointer items-center gap-1 rounded border border-border bg-background px-2.5 text-[12px] font-semibold text-muted-foreground hover:text-foreground"
                            >
                              <X size={11} /> Gỡ khỏi mục
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    {availableToAdd.length > 0 ? (
                      <select
                        defaultValue=""
                        disabled={busy}
                        onChange={e => {
                          if (!e.target.value) return;
                          void updateCategoryTemplates(cat, [...catTemplateIds, e.target.value]);
                          e.target.value = '';
                        }}
                        className="h-8 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground"
                      >
                        <option value="">+ Thêm chương trình có sẵn vào mục này...</option>
                        {availableToAdd.map(p => (
                          <option key={p.id} value={p.id}>
                            {p.title} ({p.level})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="text-[12px] text-muted-foreground">
                        Đã gắn toàn bộ chương trình hiện có vào mục này.
                      </span>
                    )}

                    <Link
                      href={`/admin/lo-trinh-mau?category=${encodeURIComponent(cat.id)}`}
                      className="inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-semibold text-primary-foreground no-underline hover:opacity-90"
                    >
                      <Plus size={13} /> Tạo chương trình mới trong mục này
                    </Link>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
