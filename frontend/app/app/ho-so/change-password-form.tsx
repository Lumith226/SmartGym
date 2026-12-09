'use client';

import * as React from 'react';
import { CheckCircle2 } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { Fields } from '../../auth/forms';
import { toast } from '../../../lib/toast';

export function ChangePasswordForm() {
  const [busy, setBusy] = React.useState(false);
  const [status, setStatus] = React.useState<{ ok: boolean; text: string } | null>(null);
  const sending = React.useRef(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    const currentPassword = String(values.get('currentPassword') ?? '');
    const newPassword = String(values.get('newPassword') ?? '');
    const confirmPassword = String(values.get('confirmPassword') ?? '');
    setStatus(null);
    if (newPassword.length < 8) {
      setStatus({ ok: false, text: 'Mật khẩu mới cần tối thiểu 8 ký tự.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setStatus({ ok: false, text: 'Hai lần nhập mật khẩu mới chưa khớp.' });
      return;
    }
    if (newPassword === currentPassword) {
      setStatus({ ok: false, text: 'Mật khẩu mới cần khác mật khẩu hiện tại.' });
      return;
    }
    sending.current = true;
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
          : data?.code === 'RATE_LIMITED'
            ? 'Bạn thử quá nhiều lần. Vui lòng đợi ít phút rồi thử lại.'
            : 'Chưa thể đổi mật khẩu. Vui lòng thử lại.';
        setStatus({ ok: false, text });
        return;
      }
      form.reset();
      toast.success('Đã đổi mật khẩu.');
      setStatus({ ok: true, text: 'Đã đổi mật khẩu. Bạn vẫn đăng nhập trên thiết bị này; các thiết bị khác cần đăng nhập lại.' });
    } catch {
      setStatus({ ok: false, text: 'Kết nối gián đoạn, vui lòng thử lại.' });
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <form onSubmit={onSubmit} className="account-form space-y-4" aria-busy={busy} onChange={() => setStatus(null)}>
        <Fields
          disabled={busy}
          fields={[
            { name: 'currentPassword', label: 'Mật khẩu hiện tại', type: 'password', autoComplete: 'current-password', maxLength: 128 },
            { name: 'newPassword', label: 'Mật khẩu mới', type: 'password', autoComplete: 'new-password', minLength: 8, maxLength: 128 },
            { name: 'confirmPassword', label: 'Nhập lại mật khẩu mới', type: 'password', autoComplete: 'new-password', minLength: 8, maxLength: 128 },
          ]}
        />
        <p id="password-help" className="m-0 text-[12px] text-muted-foreground">Tối thiểu 8 ký tự.</p>
        <Button type="submit" disabled={busy} className="w-full sm:w-auto">
          {busy ? 'Đang cập nhật…' : 'Đổi mật khẩu'}
        </Button>
      </form>
      {status && (status.ok ? (
        <p role="status" className="flex items-center gap-2 rounded-none bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
          <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" /> {status.text}
        </p>
      ) : (
        <p role="alert" className="rounded-none bg-red-50 px-3 py-2 text-sm font-medium text-red-700 dark:bg-red-950/60 dark:text-red-300">{status.text}</p>
      ))}
    </div>
  );
}
