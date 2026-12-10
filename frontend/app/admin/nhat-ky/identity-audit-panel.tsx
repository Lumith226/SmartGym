'use client';

import * as React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cmsPanel, cmsToolbar } from '../cms-design';

interface IdentityAuditRow {
  id: string;
  actorId: string | null;
  actorEmail: string | null;
  targetUserId: string;
  targetEmail: string | null;
  action: string;
  outcome: string;
  version: number;
  at: string;
  correlationId: string;
}

const ACTION_OPTIONS = [
  '', 'ADMIN_USER_CREATED', 'ADMIN_USER_UPDATED', 'ADMIN_USER_DELETED', 'ADMIN_USER_RESTORED',
  'USER_LOCKED', 'USER_UNLOCKED', 'ROLE_ADMIN', 'ROLE_USER', 'PASSWORD_CHANGED', 'REGISTER', 'LOGIN',
];

const ACTION_LABELS: Record<string, string> = {
  ADMIN_USER_CREATED: 'Quản trị tạo tài khoản', ADMIN_USER_UPDATED: 'Quản trị sửa tài khoản', ADMIN_USER_DELETED: 'Quản trị xóa tài khoản',
  ADMIN_USER_RESTORED: 'Quản trị khôi phục tài khoản', USER_LOCKED: 'Khóa tài khoản', USER_UNLOCKED: 'Mở khóa tài khoản',
  ROLE_ADMIN: 'Cấp quyền ADMIN', ROLE_USER: 'Hạ xuống USER', PASSWORD_CHANGED: 'Đổi mật khẩu', REGISTER: 'Đăng ký', LOGIN: 'Đăng nhập',
  LOGIN_GOOGLE: 'Đăng nhập Google', VERIFY_EMAIL: 'Xác minh email', RESET_PASSWORD: 'Đặt lại mật khẩu', ACCOUNT_DELETED: 'Tài khoản đã xóa',
};

const PAGE_SIZE = 25;

export function IdentityAuditPanel() {
  const [items, setItems] = React.useState<IdentityAuditRow[]>([]);
  const [total, setTotal] = React.useState(0);
  const [page, setPage] = React.useState(0);
  const [action, setAction] = React.useState('');
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(page * PAGE_SIZE) });
      if (action) params.set('action', action);
      const res = await fetch('/api/v1/admin/identity-audit?' + params.toString(), { credentials: 'same-origin', cache: 'no-store' });
      if (!res.ok) throw new Error('Không thể tải nhật ký tài khoản.');
      const data = await res.json();
      setItems(data.items ?? []);
      setTotal(data.total ?? 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi tải nhật ký.');
    } finally {
      setLoading(false);
    }
  }, [page, action]);

  React.useEffect(() => { void load(); }, [load]);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-4">
      {error && <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-2 text-sm text-destructive">{error}</p>}

      <div className={cmsPanel + ' overflow-hidden'}>
        <div className={cmsToolbar}>
          <h2 className="mr-auto text-sm font-semibold">Nhật ký tài khoản</h2>
          <select aria-label="Lọc theo hành động" value={action} onChange={e => { setAction(e.target.value); setPage(0); }} className="h-9 rounded-md border border-border bg-background px-3 text-sm">
            <option value="">Tất cả hành động tài khoản</option>
            {ACTION_OPTIONS.filter(Boolean).map(opt => <option key={opt} value={opt}>{ACTION_LABELS[opt] ?? opt}</option>)}
          </select>
        </div>
        <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border bg-muted/40 text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-4 py-3">Thời gian</th>
              <th className="px-4 py-3">Hành động</th>
              <th className="px-4 py-3">Người thực hiện</th>
              <th className="px-4 py-3">Tài khoản đích</th>
              <th className="px-4 py-3">Phiên bản</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {loading ? (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">Đang tải nhật ký người dùng...</td></tr>
            ) : items.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">Chưa có bản ghi phù hợp.</td></tr>
            ) : items.map(row => (
              <tr key={row.id} className="hover:bg-muted/20">
                <td className="px-4 py-2.5 font-mono text-xs text-muted-foreground">{new Date(row.at).toLocaleString('vi-VN')}</td>
                <td className="px-4 py-2.5"><span className="rounded border border-border px-2 py-0.5 text-xs font-semibold" title={row.action}>{ACTION_LABELS[row.action] ?? row.action}</span></td>
                <td className="px-4 py-2.5 font-mono text-xs">{row.actorEmail ?? row.actorId ?? 'SYSTEM'}</td>
                <td className="px-4 py-2.5 font-mono text-xs">{row.targetEmail ?? row.targetUserId}</td>
                <td className="px-4 py-2.5 font-mono text-xs text-muted-foreground">v{row.version}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
        <p className="border-t border-border p-3 text-xs text-muted-foreground">Tổng: {total} bản ghi</p>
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
