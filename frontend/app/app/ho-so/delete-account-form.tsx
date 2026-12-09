'use client';

import * as React from 'react';
import { Trash2 } from 'lucide-react';
import { Button } from '../../../components/ui/button';

const ERRORS: Record<string, string> = {
  INVALID_CREDENTIALS: 'Mật khẩu chưa đúng.',
  LAST_ADMIN: 'Bạn là quản trị viên cuối cùng nên chưa thể xóa tài khoản. Hãy chỉ định quản trị viên khác trước.',
  RATE_LIMITED: 'Bạn thử quá nhiều lần. Hãy đợi ít phút rồi thử lại.',
  VALIDATION_ERROR: 'Hãy nhập mật khẩu để xác nhận.',
};

/** Self-service account deletion (#24): confirmed with the password, then signed out everywhere. */
export function DeleteAccountForm({ email }: { email: string }) {
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const password = String(new FormData(event.currentTarget).get('password') ?? '');
    setError('');
    setBusy(true);
    try {
      const res = await fetch('/api/v1/me/deletion', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json', 'x-smartgym-csrf': '1' },
        body: JSON.stringify({ password }),
      });
      if (res.status === 204) { window.location.assign('/?tai-khoan=da-xoa'); return; }
      const code = (await res.json().catch(() => null))?.code as string | undefined;
      setError((code && ERRORS[code]) || 'Chưa xóa được tài khoản lúc này. Hãy thử lại sau.');
    } catch {
      setError('Mất kết nối. Hãy thử lại.');
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <Button type="button" variant="danger" onClick={() => setOpen(true)}>
        <Trash2 className="size-4" aria-hidden="true" /> Xóa tài khoản…
      </Button>
    );
  }
  return (
    <form onSubmit={onSubmit} className="grid gap-3 rounded-none border border-destructive/40 bg-destructive/5 p-4" aria-label="Xác nhận xóa tài khoản">
      <p className="text-sm text-foreground">
        Tài khoản <span className="font-semibold">{email}</span> sẽ bị khóa và đăng xuất trên mọi thiết bị. Kế hoạch, lịch, kết quả tập,
        kết quả tập và lịch sử trò chuyện sẽ bị xóa vĩnh viễn sau 7 ngày; trong thời gian đó, hãy liên hệ quản trị viên nếu muốn giữ lại.
      </p>
      <label className="grid gap-1.5 text-sm font-medium text-foreground">
        Mật khẩu hiện tại (tài khoản chỉ đăng nhập Google: nhập email)
        <input name="password" type="password" required autoComplete="current-password" maxLength={254}
          className="h-10 rounded-none border border-border bg-background px-3 text-sm" />
      </label>
      {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="danger" className="bg-destructive text-white hover:bg-destructive/90" disabled={busy}>{busy ? 'Đang xóa…' : 'Xóa vĩnh viễn tài khoản'}</Button>
        <Button type="button" variant="ghost" disabled={busy} onClick={() => { setOpen(false); setError(''); }}>Hủy</Button>
      </div>
    </form>
  );
}
