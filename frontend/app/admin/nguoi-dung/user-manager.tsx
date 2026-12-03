'use client';

import * as React from 'react';
import { ChevronLeft, ChevronRight, Lock, Pencil, Plus, RotateCcw, Search, Shield, Trash2, Unlock, UserCheck, X } from 'lucide-react';
import { cmsAction, cmsPanel } from '../cms-design';

interface AdminUser {
  id: string;
  email: string;
  displayName: string;
  timeZone: string;
  role: 'USER' | 'ADMIN';
  status: 'PENDING' | 'ACTIVE' | 'DISABLED';
  emailVerified: boolean;
  version: number;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

const STATUS_LABELS: Record<AdminUser['status'], { label: string; cls: string }> = {
  ACTIVE: { label: 'Hoạt động', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' },
  PENDING: { label: 'Chờ xác minh', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30' },
  DISABLED: { label: 'Đã khóa', cls: 'bg-destructive/15 text-destructive border-destructive/30' },
};

const PAGE_SIZE = 20;

export function UserManager() {
  const [items, setItems] = React.useState<AdminUser[]>([]);
  const [total, setTotal] = React.useState(0);
  const [page, setPage] = React.useState(0);
  const [query, setQuery] = React.useState('');
  const [roleFilter, setRoleFilter] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState('');
  const [sort, setSort] = React.useState('created_desc');
  const [includeDeleted, setIncludeDeleted] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [message, setMessage] = React.useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Create form state
  const [showCreate, setShowCreate] = React.useState(false);
  const [newEmail, setNewEmail] = React.useState('');
  const [newName, setNewName] = React.useState('');
  const [newPassword, setNewPassword] = React.useState('');
  const [newRole, setNewRole] = React.useState<'USER' | 'ADMIN'>('USER');
  const [newTz, setNewTz] = React.useState('Asia/Bangkok');

  // Edit modal state
  const [editing, setEditing] = React.useState<AdminUser | null>(null);
  const [editName, setEditName] = React.useState('');
  const [editTz, setEditTz] = React.useState('');

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(page * PAGE_SIZE), sort });
      if (query.trim()) params.set('q', query.trim());
      if (roleFilter) params.set('role', roleFilter);
      if (statusFilter) params.set('status', statusFilter);
      if (includeDeleted) params.set('includeDeleted', 'true');
      const res = await fetch('/api/v1/admin/users?' + params.toString(), { credentials: 'same-origin', cache: 'no-store' });
      if (!res.ok) throw new Error('Không thể tải danh sách người dùng.');
      const data = await res.json();
      setItems(data.items ?? []);
      setTotal(data.total ?? 0);
    } catch (error) {
      setMessage({ type: 'err', text: error instanceof Error ? error.message : 'Lỗi tải danh sách người dùng.' });
    } finally {
      setLoading(false);
    }
  }, [page, query, roleFilter, statusFilter, sort, includeDeleted]);

  React.useEffect(() => { void load(); }, [load]);

  function errText(code?: string) {
    if (code === 'CANNOT_LOCK_SELF') return 'Không thể tự khóa tài khoản của chính mình.';
    if (code === 'CANNOT_DEMOTE_SELF') return 'Không thể tự hạ quyền quản trị của chính mình.';
    if (code === 'CANNOT_DELETE_SELF') return 'Không thể tự xóa tài khoản của chính mình.';
    if (code === 'LAST_ADMIN') return 'Hệ thống cần ít nhất một Quản trị viên đang hoạt động.';
    if (code === 'EMAIL_EXISTS') return 'Email này đã tồn tại trong hệ thống.';
    if (code === 'VERSION_MISMATCH') return 'Dữ liệu vừa thay đổi bởi thao tác khác, vui lòng tải lại.';
    return 'Thao tác không thành công.';
  }

  async function createUser(e: React.FormEvent) {
    e.preventDefault();
    setBusyId('create');
    setMessage(null);
    try {
      const res = await fetch('/api/v1/admin/users', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json', 'x-smartgym-csrf': '1' },
        body: JSON.stringify({ email: newEmail.trim(), displayName: newName.trim(), password: newPassword, role: newRole, timeZone: newTz.trim() || 'Asia/Bangkok' }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(errText(data?.code));
      setMessage({ type: 'ok', text: `Đã tạo tài khoản ${data.email}.` });
      setShowCreate(false);
      setNewEmail(''); setNewName(''); setNewPassword(''); setNewRole('USER');
      setPage(0);
      await load();
    } catch (error) {
      setMessage({ type: 'err', text: error instanceof Error ? error.message : 'Tạo tài khoản thất bại.' });
    } finally {
      setBusyId(null);
    }
  }

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setBusyId(editing.id);
    setMessage(null);
    try {
      const res = await fetch(`/api/v1/admin/users/${editing.id}`, {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json', 'x-smartgym-csrf': '1', 'if-match': `"v${editing.version}"` },
        body: JSON.stringify({ displayName: editName.trim(), timeZone: editTz.trim() }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(errText(data?.code));
      setMessage({ type: 'ok', text: `Đã cập nhật hồ sơ ${editing.email}.` });
      setEditing(null);
      await load();
    } catch (error) {
      setMessage({ type: 'err', text: error instanceof Error ? error.message : 'Cập nhật thất bại.' });
    } finally {
      setBusyId(null);
    }
  }

  async function mutate(user: AdminUser, method: 'PATCH' | 'DELETE' | 'POST', pathSuffix: string, body?: unknown) {
    setBusyId(user.id);
    setMessage(null);
    try {
      const res = await fetch(`/api/v1/admin/users/${user.id}${pathSuffix}`, {
        method,
        credentials: 'same-origin',
        headers: {
          ...(body ? { 'content-type': 'application/json' } : {}),
          'x-smartgym-csrf': '1',
          'if-match': `"v${user.version}"`,
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(errText(data?.code));
      setMessage({ type: 'ok', text: `Đã cập nhật tài khoản ${user.email}.` });
      await load();
    } catch (error) {
      setMessage({ type: 'err', text: error instanceof Error ? error.message : 'Thao tác thất bại.' });
    } finally {
      setBusyId(null);
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={() => setShowCreate(v => !v)} className={cmsAction}>
          <Plus className="size-4" /> Tạo tài khoản mới
        </button>
        <label className="inline-flex items-center gap-2 text-xs text-muted-foreground">
          <input type="checkbox" checked={includeDeleted} onChange={e => { setIncludeDeleted(e.target.checked); setPage(0); }} />
          Hiển thị tài khoản đã xóa mềm
        </label>
      </div>

      {showCreate && (
        <form onSubmit={createUser} className={cmsPanel + ' grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5'}>
          <input type="email" required value={newEmail} onChange={e => setNewEmail(e.target.value)} placeholder="Email *" className="h-9 rounded-md border border-border bg-background px-3 text-sm" />
          <input type="text" required value={newName} onChange={e => setNewName(e.target.value)} placeholder="Tên hiển thị *" className="h-9 rounded-md border border-border bg-background px-3 text-sm" />
          <input type="password" required minLength={8} value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder="Mật khẩu (>=8 ký tự) *" className="h-9 rounded-md border border-border bg-background px-3 text-sm" />
          <select value={newRole} onChange={e => setNewRole(e.target.value as 'USER' | 'ADMIN')} className="h-9 rounded-md border border-border bg-background px-3 text-sm">
            <option value="USER">Vai trò: USER</option>
            <option value="ADMIN">Vai trò: ADMIN</option>
          </select>
          <div className="flex gap-2">
            <button type="submit" disabled={busyId === 'create'} className="h-9 flex-1 rounded-md bg-primary px-3 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50">
              Lưu
            </button>
            <button type="button" onClick={() => setShowCreate(false)} className="h-9 rounded-md border border-border px-3 text-sm hover:bg-accent">
              Hủy
            </button>
          </div>
        </form>
      )}

      {editing && (
        <form onSubmit={saveEdit} className={cmsPanel + ' flex flex-wrap items-end gap-3 border-primary/40 p-4'}>
          <div className="min-w-48 flex-1">
            <label className="mb-1 block text-xs text-muted-foreground">Tên hiển thị ({editing.email})</label>
            <input type="text" required value={editName} onChange={e => setEditName(e.target.value)} className="h-9 w-full rounded-md border border-border bg-background px-3 text-sm" />
          </div>
          <div className="min-w-40">
            <label className="mb-1 block text-xs text-muted-foreground">Múi giờ (IANA)</label>
            <input type="text" required value={editTz} onChange={e => setEditTz(e.target.value)} className="h-9 w-full rounded-md border border-border bg-background px-3 text-sm" />
          </div>
          <button type="submit" disabled={busyId === editing.id} className="h-9 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground">Cập nhật</button>
          <button type="button" onClick={() => setEditing(null)} className="h-9 rounded-md border border-border px-3 text-sm"><X className="size-4" /></button>
        </form>
      )}

      <div className={cmsPanel + ' flex flex-wrap items-center gap-3 p-4'}>
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={e => { setQuery(e.target.value); setPage(0); }}
            placeholder="Tìm theo email hoặc tên hiển thị..."
            className="h-9 w-full rounded-md border border-border bg-background pr-3 pl-9 text-sm"
          />
        </div>
        <select value={roleFilter} onChange={e => { setRoleFilter(e.target.value); setPage(0); }} className="h-9 rounded-md border border-border bg-background px-3 text-sm">
          <option value="">Tất cả vai trò</option>
          <option value="USER">Người dùng (USER)</option>
          <option value="ADMIN">Quản trị viên (ADMIN)</option>
        </select>
        <select value={statusFilter} onChange={e => { setStatusFilter(e.target.value); setPage(0); }} className="h-9 rounded-md border border-border bg-background px-3 text-sm">
          <option value="">Tất cả trạng thái</option>
          <option value="ACTIVE">Hoạt động</option>
          <option value="PENDING">Chờ xác minh</option>
          <option value="DISABLED">Đã khóa</option>
        </select>
        <select value={sort} onChange={e => { setSort(e.target.value); setPage(0); }} className="h-9 rounded-md border border-border bg-background px-3 text-sm">
          <option value="created_desc">Mới nhất</option>
          <option value="created_asc">Cũ nhất</option>
          <option value="email_asc">Email A–Z</option>
        </select>
        <span className="text-xs text-muted-foreground">Tổng: {total}</span>
      </div>

      {message && (
        <p role="status" className={message.type === 'ok'
          ? 'rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-700 dark:text-emerald-300'
          : 'rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-sm text-destructive'}>
          {message.text}
        </p>
      )}

      <div className={cmsPanel + ' overflow-x-auto'}>
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border bg-muted/40 text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-4 py-3">Tài khoản</th>
              <th className="px-4 py-3">Vai trò</th>
              <th className="px-4 py-3">Trạng thái</th>
              <th className="px-4 py-3">Ngày tạo</th>
              <th className="px-4 py-3 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {loading ? (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">Đang tải danh sách người dùng...</td></tr>
            ) : items.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">Không tìm thấy tài khoản phù hợp.</td></tr>
            ) : items.map(user => {
              const badge = STATUS_LABELS[user.status];
              const busy = busyId === user.id;
              return (
                <tr key={user.id} className={user.deletedAt ? 'bg-destructive/5 opacity-75' : 'hover:bg-muted/20'}>
                  <td className="px-4 py-3">
                    <div className="font-medium text-foreground">{user.displayName} {user.deletedAt && <span className="ml-1 rounded bg-destructive/15 px-1.5 py-0.5 text-[10px] text-destructive">Đã xóa mềm</span>}</div>
                    <div className="font-mono text-xs text-muted-foreground">{user.email} · {user.timeZone}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-1 rounded border border-border px-2 py-0.5 font-mono text-xs font-semibold">
                      {user.role === 'ADMIN' ? <Shield className="size-3 text-primary" /> : <UserCheck className="size-3 text-muted-foreground" />}
                      {user.role}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${badge.cls}`}>
                      {badge.label}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                    {new Date(user.createdAt).toLocaleDateString('vi-VN')}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex flex-wrap justify-end gap-1.5">
                      {user.deletedAt ? (
                        <button type="button" disabled={busy} onClick={() => mutate(user, 'POST', '/restore')}
                          className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                          <RotateCcw className="size-3" /> Khôi phục
                        </button>
                      ) : (
                        <>
                          <button type="button" disabled={busy} onClick={() => { setEditing(user); setEditName(user.displayName); setEditTz(user.timeZone); }}
                            className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs font-medium hover:border-primary hover:text-primary">
                            <Pencil className="size-3" /> Sửa
                          </button>
                          {user.status === 'ACTIVE' && (
                            <button type="button" disabled={busy} onClick={() => mutate(user, 'PATCH', '/role', { role: user.role === 'ADMIN' ? 'USER' : 'ADMIN' })}
                              className="rounded-md border border-border px-2 py-1 text-xs font-medium hover:border-primary hover:text-primary disabled:opacity-50">
                              {user.role === 'ADMIN' ? 'Hạ USER' : 'Lên ADMIN'}
                            </button>
                          )}
                          {user.status === 'DISABLED' ? (
                            <button type="button" disabled={busy || !user.emailVerified} onClick={() => mutate(user, 'PATCH', '/status', { status: 'ACTIVE' })}
                              className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                              <Unlock className="size-3" /> Mở
                            </button>
                          ) : (
                            <button type="button" disabled={busy} onClick={() => mutate(user, 'PATCH', '/status', { status: 'DISABLED' })}
                              className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-xs font-medium text-amber-700 dark:text-amber-300">
                              <Lock className="size-3" /> Khóa
                            </button>
                          )}
                          <button type="button" disabled={busy} onClick={() => { if (window.confirm(`Xóa mềm tài khoản ${user.email}?`)) void mutate(user, 'DELETE', ''); }}
                            className="inline-flex items-center gap-1 rounded-md border border-destructive/40 bg-destructive/10 px-2 py-1 text-xs font-medium text-destructive">
                            <Trash2 className="size-3" /> Xóa
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>Trang {page + 1} / {totalPages}</span>
        <div className="flex gap-2">
          <button type="button" disabled={page <= 0} onClick={() => setPage(p => Math.max(0, p - 1))}
            className="inline-flex items-center gap-1 rounded-md border border-border px-3 py-1.5 font-medium hover:bg-accent disabled:opacity-40">
            <ChevronLeft className="size-3.5" /> Trang trước
          </button>
          <button type="button" disabled={page + 1 >= totalPages} onClick={() => setPage(p => p + 1)}
            className="inline-flex items-center gap-1 rounded-md border border-border px-3 py-1.5 font-medium hover:bg-accent disabled:opacity-40">
            Trang sau <ChevronRight className="size-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
