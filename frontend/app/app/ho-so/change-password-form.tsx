'use client';

import * as React from 'react';

export function ChangePasswordForm() {
  const [currentPassword, setCurrentPassword] = React.useState('');
  const [newPassword, setNewPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [status, setStatus] = React.useState<{ ok: boolean; text: string } | null>(null);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setStatus(null);
    if (newPassword.length < 8) {
      setStatus({ ok: false, text: 'Mật khẩu mới cần tối thiểu 8 ký tự.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setStatus({ ok: false, text: 'Xác nhận mật khẩu mới chưa khớp.' });
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/v1/me/password', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json', 'x-smartgym-csrf': '1' },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        const text = data?.code === 'INVALID_CREDENTIALS'
          ? 'Mật khẩu hiện tại không đúng.'
          : 'Chưa thể đổi mật khẩu. Vui lòng thử lại.';
        setStatus({ ok: false, text });
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setStatus({ ok: true, text: 'Đổi mật khẩu thành công. Các phiên đăng nhập cũ trên thiết bị khác đã được thu hồi.' });
    } catch {
      setStatus({ ok: false, text: 'Kết nối gián đoạn, vui lòng thử lại.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-4">
      <label className="grid gap-1.5 text-sm font-medium">
        Mật khẩu hiện tại
        <input
          type="password"
          required
          autoComplete="current-password"
          value={currentPassword}
          onChange={e => setCurrentPassword(e.target.value)}
          className="h-10 rounded-lg border border-border bg-background px-3 text-sm"
        />
      </label>
      <label className="grid gap-1.5 text-sm font-medium">
        Mật khẩu mới (tối thiểu 8 ký tự)
        <input
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          value={newPassword}
          onChange={e => setNewPassword(e.target.value)}
          className="h-10 rounded-lg border border-border bg-background px-3 text-sm"
        />
      </label>
      <label className="grid gap-1.5 text-sm font-medium">
        Nhập lại mật khẩu mới
        <input
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          value={confirmPassword}
          onChange={e => setConfirmPassword(e.target.value)}
          className="h-10 rounded-lg border border-border bg-background px-3 text-sm"
        />
      </label>
      {status && (
        <p role="status" className={status.ok ? 'text-sm font-medium text-emerald-700' : 'text-sm font-medium text-destructive'}>
          {status.text}
        </p>
      )}
      <div>
        <button
          type="submit"
          disabled={busy}
          className="inline-flex min-h-10 items-center justify-center rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
        >
          {busy ? 'Đang cập nhật...' : 'Đổi mật khẩu'}
        </button>
      </div>
    </form>
  );
}
