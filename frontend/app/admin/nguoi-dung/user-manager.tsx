'use client';

import * as React from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Lock, Pencil, Plus, RefreshCw, RotateCcw, Search, Shield, Trash2, Unlock, UserCheck } from 'lucide-react';
import { cmsAction, cmsPanel } from '../cms-design';
import { toast } from '../../../lib/toast';
import { confirmDialog } from '../../../components/ui/confirm-dialog';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../../../components/ui/dialog';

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
  lastActiveAt?: string | null;
}

const STATUS_LABELS: Record<AdminUser['status'], { label: string; cls: string }> = {
  ACTIVE: { label: 'Hoạt động', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' },
  PENDING: { label: 'Chờ xác minh', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30' },
  DISABLED: { label: 'Đã khóa', cls: 'bg-destructive/15 text-destructive border-destructive/30' },
};

const PAGE_SIZES = [10, 20, 50, 100];
const field = 'h-9 w-full rounded-md border border-border bg-background px-3 text-sm';
const headerSelect = 'h-7 rounded border border-transparent bg-transparent pr-1 text-xs font-semibold uppercase hover:border-border';

export function UserManager() {
  const [items, setItems] = React.useState<AdminUser[]>([]);
  const [total, setTotal] = React.useState(0);
  const [page, setPage] = React.useState(0);
  const [pageSize, setPageSize] = React.useState(20);
  const [viewing, setViewing] = React.useState<AdminUser | null>(null);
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
      const params = new URLSearchParams({ limit: String(pageSize), offset: String(page * pageSize), sort });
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
  }, [page, pageSize, query, roleFilter, statusFilter, sort, includeDeleted]);

  React.useEffect(() => { void load(); }, [load]);

  function errText(code?: string) {
    if (code === 'CANNOT_LOCK_SELF') return 'Không thể tự khóa tài khoản của chính mình.';
    if (code === 'CANNOT_DEMOTE_SELF') return 'Không thể tự hạ quyền quản trị của chính mình.';
    if (code === 'CANNOT_DELETE_SELF') return 'Không thể tự xóa tài khoản của chính mình.';
    if (code === 'LAST_ADMIN') return 'Hệ thống cần ít nhất một Quản trị viên đang hoạt động.';
    if (code === 'EMAIL_EXISTS') return 'Email này đã tồn tại trong hệ thống.';
    if (code === 'VERSION_MISMATCH') return 'Dữ liệu vừa thay đổi bởi thao tác khác, vui lòng tải lại.';
    if (code === 'EMAIL_UNVERIFIED') return 'Tài khoản chưa xác minh email.';
    if (code === 'USER_NOT_ACTIVE') return 'Tài khoản không ở trạng thái hoạt động.';
    if (code === 'DELETION_IN_PROGRESS') return 'Tài khoản đang trong quá trình xóa.';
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

  async function confirmRole(user: AdminUser) {
    const role = user.role === 'ADMIN' ? 'USER' : 'ADMIN';
    const ok = await confirmDialog({
      title: role === 'ADMIN' ? `Cấp quyền quản trị cho ${user.email}?` : `Hạ ${user.email} xuống USER?`,
      description: role === 'ADMIN' ? 'Người này sẽ quản lý được toàn bộ nội dung và tài khoản.' : 'Người này sẽ không vào được trang quản trị nữa.',
      confirmLabel: role === 'ADMIN' ? 'Cấp quyền' : 'Hạ quyền',
      cancelLabel: 'Hủy',
      variant: 'destructive',
    });
    if (ok) await mutate(user, 'PATCH', '/role', { role });
  }

  async function confirmLock(user: AdminUser) {
    const ok = await confirmDialog({
      title: `Khóa tài khoản ${user.email}?`,
      description: 'Người này sẽ không đăng nhập được cho đến khi được mở khóa.',
      confirmLabel: 'Khóa tài khoản',
      cancelLabel: 'Hủy',
      variant: 'destructive',
    });
    if (ok) await mutate(user, 'PATCH', '/status', { status: 'DISABLED' });
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const SortIcon = sort === 'created_desc' ? ArrowDown : sort === 'created_asc' ? ArrowUp : ArrowUpDown;
  // Uses the same public request endpoints as the sign-in page: the user sets the password, never the admin.
  async function sendEmail(user: AdminUser, endpoint: 'verification-requests' | 'password-reset-requests', purpose: string) {
    setBusyId(user.id);
    try {
      const res = await fetch('/api/v1/auth/' + endpoint, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json', 'x-smartgym-csrf': '1' },
        body: JSON.stringify({ email: user.email }),
      });
      if (res.ok) toast.success(`Đã gửi yêu cầu ${purpose}`, `Email sẽ tới ${user.email}.`);
      else toast.error('Chưa gửi được email', res.status === 429 ? 'Gửi quá nhiều lần, thử lại sau.' : 'Vui lòng thử lại sau.');
    } catch {
      toast.error('Lỗi kết nối', 'Chưa nhận được phản hồi từ máy chủ.');
    } finally {
      setBusyId(null);
    }
  }

  const errorNote = message?.type === 'err' && <p role="alert" className="text-sm text-destructive">{message.text}</p>;

  return (
    <div className="space-y-4">
      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent className="cms-surface rounded-xl text-foreground">
          <DialogTitle>Thêm tài khoản</DialogTitle>
          <DialogDescription>Tạo tài khoản mới và chọn vai trò.</DialogDescription>
          <form onSubmit={createUser} className="grid gap-3">
            <label className="grid gap-1 text-sm font-medium">Email
              <input type="email" required value={newEmail} onChange={e => setNewEmail(e.target.value)} className={field} />
            </label>
            <label className="grid gap-1 text-sm font-medium">Tên hiển thị
              <input type="text" required value={newName} onChange={e => setNewName(e.target.value)} className={field} />
            </label>
            <label className="grid gap-1 text-sm font-medium">Mật khẩu (từ 8 ký tự)
              <input type="password" required minLength={8} autoComplete="new-password" value={newPassword} onChange={e => setNewPassword(e.target.value)} className={field} />
            </label>
            <label className="grid gap-1 text-sm font-medium">Vai trò
              <select value={newRole} onChange={e => setNewRole(e.target.value as 'USER' | 'ADMIN')} className={field}>
                <option value="USER">Người dùng</option>
                <option value="ADMIN">Quản trị viên</option>
              </select>
            </label>
            {errorNote}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowCreate(false)} className="h-9 rounded-md border border-border px-4 text-sm hover:bg-accent">Hủy</button>
              <button type="submit" disabled={busyId === 'create'} className={cmsAction + ' disabled:opacity-50'}>Tạo tài khoản</button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!editing} onOpenChange={open => { if (!open) setEditing(null); }}>
        <DialogContent className="cms-surface rounded-xl text-foreground">
          <DialogTitle>Sửa tài khoản</DialogTitle>
          <DialogDescription>{editing?.email}</DialogDescription>
          <form onSubmit={saveEdit} className="grid gap-3">
            <label className="grid gap-1 text-sm font-medium">Tên hiển thị
              <input type="text" required value={editName} onChange={e => setEditName(e.target.value)} className={field} />
            </label>
            <label className="grid gap-1 text-sm font-medium">Múi giờ (IANA)
              <input type="text" required value={editTz} onChange={e => setEditTz(e.target.value)} className={field} />
            </label>
            {errorNote}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditing(null)} className="h-9 rounded-md border border-border px-4 text-sm hover:bg-accent">Hủy</button>
              <button type="submit" disabled={busyId === editing?.id} className={cmsAction + ' disabled:opacity-50'}>Cập nhật</button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!viewing} onOpenChange={open => { if (!open) setViewing(null); }}>
        <DialogContent className="cms-surface rounded-xl text-foreground">
          <DialogTitle>{viewing?.displayName}</DialogTitle>
          <DialogDescription>{viewing?.email}</DialogDescription>
          {viewing && <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
            {([
              ['Vai trò', viewing.role === 'ADMIN' ? 'Quản trị viên' : 'Người dùng'],
              ['Trạng thái', viewing.deletedAt ? 'Đã xóa mềm' : STATUS_LABELS[viewing.status].label],
              ['Xác minh email', viewing.emailVerified ? 'Đã xác minh' : 'Chưa xác minh'],
              ['Múi giờ', viewing.timeZone],
              ['Ngày tạo', new Date(viewing.createdAt).toLocaleString('vi-VN')],
              ['Hoạt động gần nhất', viewing.lastActiveAt ? new Date(viewing.lastActiveAt).toLocaleString('vi-VN') : 'Chưa đăng nhập'],
              ['Cập nhật lần cuối', new Date(viewing.updatedAt).toLocaleString('vi-VN')],
              ['Mã tài khoản', viewing.id],
            ]).map(([name, value]) => <React.Fragment key={name}><dt className="text-muted-foreground">{name}</dt><dd className="break-all">{value}</dd></React.Fragment>)}
          </dl>}
          {viewing && !viewing.deletedAt && viewing.status !== 'DISABLED' && (
            <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-3">
              {!viewing.emailVerified && <button type="button" disabled={!!busyId} onClick={() => void sendEmail(viewing, 'verification-requests', 'xác minh')}
                className="h-9 rounded-md border border-border px-3 text-sm hover:bg-accent disabled:opacity-50">Gửi lại email xác minh</button>}
              <button type="button" disabled={!!busyId} onClick={() => void sendEmail(viewing, 'password-reset-requests', 'đặt lại mật khẩu')}
                className="h-9 rounded-md border border-border px-3 text-sm hover:bg-accent disabled:opacity-50">Gửi email đặt lại mật khẩu</button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {message && !showCreate && !editing && (
        <p role="status" className={message.type === 'ok'
          ? 'rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-700 dark:text-emerald-300'
          : 'rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-sm text-destructive'}>
          {message.text}
        </p>
      )}

      <div className={cmsPanel}>
        <div className="flex flex-wrap items-center gap-3 border-b border-border p-3">
          <h2 className="mr-auto text-sm font-semibold">Danh sách tài khoản</h2>
          <label className="inline-flex items-center gap-2 text-xs text-muted-foreground">
            <input type="checkbox" checked={includeDeleted} onChange={e => { setIncludeDeleted(e.target.checked); setPage(0); }} />
            Hiện tài khoản đã xóa
          </label>
          <div className="relative w-64">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <input type="search" value={query} onChange={e => { setQuery(e.target.value); setPage(0); }}
              aria-label="Tìm tài khoản" placeholder="Tìm email hoặc tên..." className={field + ' pl-9'} />
          </div>
          <button type="button" onClick={() => void load()} disabled={loading}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border px-3 text-xs font-medium hover:bg-accent disabled:opacity-50">
            <RefreshCw className={'size-3.5' + (loading ? ' animate-spin' : '')} /> Tải lại
          </button>
          <button type="button" onClick={() => { setMessage(null); setShowCreate(true); }} className={cmsAction}>
            <Plus className="size-4" /> Thêm mới
          </button>
        </div>
        <div className="overflow-x-auto">
        <table className="w-full text-left text-sm" aria-label="Danh sách tài khoản">
          <thead className="border-b border-border bg-muted/40 text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-4 py-2">
                <button type="button" onClick={() => { setSort(sort === 'email_asc' ? 'created_desc' : 'email_asc'); setPage(0); }}
                  className="inline-flex items-center gap-1 font-semibold uppercase hover:text-foreground">
                  Tài khoản {sort === 'email_asc' ? <ArrowUp className="size-3" /> : <ArrowUpDown className="size-3" />}
                </button>
              </th>
              <th className="px-4 py-2">
                <select aria-label="Lọc theo vai trò" value={roleFilter} onChange={e => { setRoleFilter(e.target.value); setPage(0); }} className={headerSelect}>
                  <option value="">Vai trò</option>
                  <option value="USER">USER</option>
                  <option value="ADMIN">ADMIN</option>
                </select>
              </th>
              <th className="px-4 py-2">
                <select aria-label="Lọc theo trạng thái" value={statusFilter} onChange={e => { setStatusFilter(e.target.value); setPage(0); }} className={headerSelect}>
                  <option value="">Trạng thái</option>
                  <option value="ACTIVE">Hoạt động</option>
                  <option value="PENDING">Chờ xác minh</option>
                  <option value="DISABLED">Đã khóa</option>
                </select>
              </th>
              <th className="px-4 py-2">
                <button type="button" onClick={() => { setSort(sort === 'created_desc' ? 'created_asc' : 'created_desc'); setPage(0); }}
                  className="inline-flex items-center gap-1 font-semibold uppercase hover:text-foreground">
                  Ngày tạo <SortIcon className="size-3" />
                </button>
              </th>
              <th className="px-4 py-2 text-right">Thao tác</th>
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
                    <div className="font-medium text-foreground"><button type="button" onClick={() => setViewing(user)} className="text-left hover:text-primary hover:underline">{user.displayName}</button> {user.deletedAt && <span className="ml-1 rounded bg-destructive/15 px-1.5 py-0.5 text-[12px] text-destructive">Đã xóa mềm</span>}</div>
                    <div className="text-xs text-muted-foreground">{user.email}</div>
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
                          <button type="button" disabled={busy} onClick={() => { setMessage(null); setEditing(user); setEditName(user.displayName); setEditTz(user.timeZone); }}
                            className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs font-medium hover:border-primary hover:text-primary">
                            <Pencil className="size-3" /> Sửa
                          </button>
                          {user.status === 'ACTIVE' && (
                            <button type="button" disabled={busy} onClick={() => void confirmRole(user)}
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
                            <button type="button" disabled={busy} onClick={() => void confirmLock(user)}
                              className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-xs font-medium text-amber-700 dark:text-amber-300">
                              <Lock className="size-3" /> Khóa
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busy}
                            onClick={async () => {
                              const ok = await confirmDialog({
                                title: `Xóa mềm tài khoản ${user.email}?`,
                                description: 'Tài khoản sẽ bị vô hiệu hóa và chuyển sang trạng thái đã xóa.',
                                confirmLabel: 'Xóa tài khoản',
                                cancelLabel: 'Hủy',
                                variant: 'destructive',
                              });
                              if (ok) void mutate(user, 'DELETE', '');
                            }}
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
        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border p-3 text-xs text-muted-foreground">
          <span className="mr-auto">{total ? `${page * pageSize + 1}–${Math.min((page + 1) * pageSize, total)} trên ${total} tài khoản` : '0 tài khoản'}</span>
          <select aria-label="Số dòng mỗi trang" value={pageSize} onChange={e => { setPageSize(Number(e.target.value)); setPage(0); }} className="h-8 rounded-md border border-border bg-background px-2">
            {PAGE_SIZES.map(size => <option key={size} value={size}>{size} / trang</option>)}
          </select>
          <button type="button" aria-label="Trang trước" disabled={page <= 0} onClick={() => setPage(p => Math.max(0, p - 1))}
            className="grid size-8 place-items-center rounded-md border border-border hover:bg-accent disabled:opacity-40">
            <ChevronLeft className="size-3.5" />
          </button>
          <span>{page + 1} / {totalPages}</span>
          <button type="button" aria-label="Trang sau" disabled={page + 1 >= totalPages} onClick={() => setPage(p => p + 1)}
            className="grid size-8 place-items-center rounded-md border border-border hover:bg-accent disabled:opacity-40">
            <ChevronRight className="size-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
