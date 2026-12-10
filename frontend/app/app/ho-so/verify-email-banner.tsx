'use client';

import { useEffect, useState } from 'react';
import { MailWarning } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { toast } from '../../../lib/toast';

/** Soft email verification prompt shown in Profile when the user has not verified their email yet. */
export function VerifyEmailPrompt({ email }: { email: string }) {
  const [pending, setPending] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setTimeout(() => setCooldown(c => c - 1), 1000);
    return () => window.clearTimeout(t);
  }, [cooldown]);

  async function resend() {
    if (pending || cooldown > 0) return;
    setPending(true);
    try {
      const res = await fetch('/api/v1/auth/verification-requests', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-SmartGym-CSRF': '1' },
        body: JSON.stringify({ email }),
      });
      if (res.ok) {
        setCooldown(60);
        toast.success('Đã gửi email xác minh', `Kiểm tra hộp thư ${email} để hoàn tất xác minh.`);
      } else {
        toast.error('Chưa gửi được email', 'Vui lòng thử lại sau ít phút.');
      }
    } catch {
      toast.error('Lỗi kết nối', 'Chưa nhận được phản hồi từ máy chủ.');
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mt-2 rounded-none border border-amber-500/30 bg-amber-500/10 p-3 text-xs">
      <div className="flex items-start gap-2 text-amber-800 dark:text-amber-300">
        <MailWarning className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <div className="space-y-1">
          <p className="font-semibold">Email chưa xác minh</p>
          <p className="leading-relaxed text-muted-foreground">
            Xác minh để nhận nhắc lịch tập và dễ khôi phục mật khẩu khi cần.
          </p>
        </div>
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={pending || cooldown > 0}
        onClick={() => void resend()}
        className="mt-2.5 h-8 w-full rounded-none text-xs"
      >
        {pending ? 'Đang gửi...' : cooldown > 0 ? `Gửi lại sau ${cooldown}s` : 'Gửi email xác minh'}
      </Button>
    </div>
  );
}
