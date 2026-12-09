'use client';

import { FormEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  LogOut,
  MailCheck,
  ArrowRight,
} from 'lucide-react';
import { fieldError } from './validation';
import { safeReturnPath } from './navigation';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { cn } from '../../lib/utils';
import { toast } from '../../lib/toast';
import { Dropdown } from '../../components/ui/dropdown-select';

const errors: Record<string, string> = {
  EMAIL_ALREADY_REGISTERED: 'Email này đã được đăng ký. Hãy đăng nhập hoặc đặt lại mật khẩu nếu bạn đã quên.',
  INVALID_CREDENTIALS: 'Email hoặc mật khẩu chưa đúng.',
  EMAIL_UNVERIFIED: 'Email chưa được xác minh. Hãy kiểm tra hộp thư hoặc yêu cầu gửi lại liên kết.',
  ACTION_EXPIRED: 'Liên kết đã hết hạn hoặc đã được sử dụng. Hãy yêu cầu liên kết mới.',
  VALIDATION_ERROR: 'Thông tin chưa hợp lệ. Hãy kiểm tra lại các trường đã nhập.',
  RATE_LIMITED: 'Bạn đã thử quá nhiều lần. Hãy đợi 15 phút rồi thử lại.',
  UNAUTHENTICATED: 'Phiên đăng nhập đã hết hiệu lực. Hãy đăng nhập lại.',
  CSRF_REJECTED: 'Không thể xác nhận yêu cầu. Hãy tải lại trang rồi thử lại.',
  AUTH_UNAVAILABLE: 'Dịch vụ tài khoản đang gián đoạn. Vui lòng thử lại sau ít phút.',
};

type Result = { ok: boolean; code?: string; data?: unknown };

function useCommand() {
  const [ready, setReady] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [errorCode, setErrorCode] = useState('');
  const active = useRef<AbortController | null>(null);

  useEffect(() => {
    setReady(true);
    return () => active.current?.abort();
  }, []);

  async function send(path: string, body: Record<string, string>, method = 'POST'): Promise<Result> {
    if (active.current) return { ok: false };
    const controller = new AbortController();
    active.current = controller;
    const timer = setTimeout(() => controller.abort(), 12000);
    setPending(true);
    setError('');
    setErrorCode('');
    try {
      const response = await fetch(path, {
        method,
        credentials: 'same-origin',
        cache: 'no-store',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json', 'X-SmartGym-CSRF': '1' },
        body: JSON.stringify(body),
      });
      const data = response.status === 204 || response.status === 202 ? null : await response.json();
      if (!response.ok) {
        const code = typeof data?.code === 'string' ? data.code : '';
        const msg = errors[code] ?? 'Dịch vụ tài khoản đang gián đoạn. Bạn có thể thử lại sau.';
        setError(msg);
        setErrorCode(code);
        if (code !== 'VALIDATION_ERROR') toast.error('Lỗi xác thực', msg);
        return { ok: false, code };
      }
      return { ok: true, data };
    } catch {
      if (!controller.signal.aborted || active.current === controller) {
        const msg = 'Chưa nhận được phản hồi. Hãy kiểm tra kết nối trước khi thử lại.';
        setError(msg);
        toast.error('Lỗi kết nối', msg);
      }
      return { ok: false };
    } finally {
      clearTimeout(timer);
      active.current = null;
      setPending(false);
    }
  }

  return {
    ready,
    pending,
    error,
    errorCode,
    send,
    clearError: () => {
      setError('');
      setErrorCode('');
    },
  };
}

type Field = {
  name: string;
  label: string;
  type?: string;
  placeholder?: string;
  autoComplete?: string;
  minLength?: number;
  maxLength?: number;
  value?: string;
  forgotLink?: boolean;
  description?: string;
};

export function Fields({
  fields,
  disabled = false,
  fieldErrors = {},
}: {
  fields: Field[];
  disabled?: boolean;
  fieldErrors?: Record<string, string>;
}) {
  const [showPasswords, setShowPasswords] = useState<Record<string, boolean>>({});

  return (
    <div className="space-y-4">
      {fields.map(field => {
        const isPassword = field.type === 'password';
        const visible = !!showPasswords[field.name];
        const actualType = isPassword ? (visible ? 'text' : 'password') : (field.type ?? 'text');

        return (
          <div key={field.name} className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor={`field-${field.name}`}
                className="text-[13px] font-semibold text-foreground/90"
              >
                {field.label}
              </label>
            </div>
            <div className="relative flex items-center">
              <Input
                id={`field-${field.name}`}
                name={field.name}
                type={actualType}
                required
                disabled={disabled}
                placeholder={field.placeholder}
                autoComplete={field.autoComplete}
                minLength={field.minLength}
                maxLength={field.maxLength ?? 120}
                defaultValue={field.value}
                aria-invalid={Boolean(fieldErrors[field.name])}
                aria-describedby={[fieldErrors[field.name] ? `field-${field.name}-error` : '', field.description ? `field-${field.name}-help` : field.autoComplete === 'new-password' ? 'password-help' : ''].filter(Boolean).join(' ') || undefined}
                onInvalid={event => { event.currentTarget.setCustomValidity(fieldError(field, event.currentTarget.value)); }}
                onInput={event => { event.currentTarget.setCustomValidity(''); }}
                className={cn(
                  'h-11 rounded-none border border-border/70 bg-muted/40 px-3.5 text-[14px] text-foreground shadow-xs transition-all placeholder:text-muted-foreground hover:border-border hover:bg-muted/70 focus-visible:border-primary focus-visible:bg-background focus-visible:ring-2 focus-visible:ring-primary/20',
                  isPassword && 'pr-10',
                  fieldErrors[field.name] && 'border-destructive focus-visible:border-destructive',
                )}
              />
              {isPassword && (
                <button
                  type="button"
                  onClick={() =>
                    setShowPasswords(prev => ({ ...prev, [field.name]: !prev[field.name] }))
                  }
                  aria-label={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  className="absolute right-2.5 inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-none text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground"
                >
                  {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              )}
            </div>
            {fieldErrors[field.name] && <p id={`field-${field.name}-error`} className="text-xs font-medium text-destructive">{fieldErrors[field.name]}</p>}
            {field.forgotLink && (
              <div className="text-right">
                <Link
                  href="/quen-mat-khau"
                  className="text-[12px] font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                >
                  Quên mật khẩu?
                </Link>
              </div>
            )}
            {field.description && (
              <p id={`field-${field.name}-help`} className="text-sm text-muted-foreground">{field.description}</p>
            )}
          </div>
        );
      })}
    </div>
  );
}

const emailField: Field = {
  name: 'email',
  label: 'Email',
  type: 'email',
  placeholder: 'name@example.com',
  autoComplete: 'email',
  maxLength: 254,
};

const newPassword: Field = {
  name: 'password',
  label: 'Mật khẩu',
  type: 'password',
  placeholder: 'Nhập mật khẩu',
  autoComplete: 'new-password',
  minLength: 8,
  maxLength: 128,
};

function PasswordHelp() {
  return <p id="password-help" className="m-0 text-[12px] text-muted-foreground">Tối thiểu 8 ký tự.</p>;
}

export function AccountForm({
  kind,
  next = '/app',
}: {
  kind: 'register' | 'login' | 'forgot' | 'resend';
  next?: string;
}) {
  const command = useCommand();
  const [success, setSuccess] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submittedEmail, setSubmittedEmail] = useState('');
  const [resendIn, setResendIn] = useState(0);
  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn(value => Math.max(0, value - 1)), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  const settings = {
    register: {
      endpoint: 'register',
      button: 'Tạo tài khoản',
      fields: [
        {
          name: 'displayName',
          label: 'Họ và tên',
          placeholder: 'Nguyễn Văn A',
          autoComplete: 'name',
          maxLength: 120,
        },
        emailField,
        newPassword,
        { ...newPassword, name: 'confirmPassword', label: 'Nhập lại mật khẩu', placeholder: 'Nhập lại mật khẩu' },
      ],
    },
    login: {
      endpoint: 'login',
      button: 'Đăng nhập',
      fields: [
        emailField,
        {
          ...newPassword,
          minLength: 1,
          autoComplete: 'current-password',
          forgotLink: true,
        },
      ],
    },
    forgot: {
      endpoint: 'password-reset-requests',
      button: 'Gửi liên kết đặt lại',
      fields: [emailField],
    },
    resend: {
      endpoint: 'verification-requests',
      button: 'Gửi lại email xác minh',
      fields: [emailField],
    },
  }[kind];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = Object.fromEntries(new FormData(form)) as Record<string, string>;
    const invalid: Record<string, string> = {};
    for (const field of settings.fields) {
      const message = fieldError(field, body[field.name] ?? '');
      if (message) invalid[field.name] = message;
    }
    if (kind === 'register' && !invalid.password && !invalid.confirmPassword && body.password !== body.confirmPassword) invalid.confirmPassword = 'Mật khẩu chưa khớp nhau.';
    setFieldErrors(invalid);
    command.clearError();
    if (Object.keys(invalid).length) {
      (form.elements.namedItem(Object.keys(invalid)[0]) as HTMLInputElement)?.focus();
      return;
    }
    body.email = body.email.trim();
    delete body.confirmPassword;
    if (body.displayName) body.displayName = body.displayName.trim();
    const res = await command.send('/api/v1/auth/' + settings.endpoint, body);
    if (res.ok) {
      window.dispatchEvent(new Event('smartgym:auth-changed'));
      if (kind === 'login') {
        toast.success('Đăng nhập thành công!', 'Chào mừng bạn quay lại SmartGym.');
        window.location.replace(safeReturnPath(next));
      } else if (kind === 'register') {
        // Soft verification: attempt immediate sign-in so new users enter the app right away
        const loginRes = await command.send('/api/v1/auth/login', { email: body.email, password: body.password });
        if (loginRes.ok) {
          window.dispatchEvent(new Event('smartgym:auth-changed'));
          toast.success('Đăng ký thành công!', 'Bạn có thể xác minh email bất cứ lúc nào trong phần Hồ sơ.');
          window.location.replace(safeReturnPath(next));
          return;
        }
        toast.info('Kiểm tra email của bạn', 'Nếu email này đã có tài khoản (kể cả đăng nhập bằng Google), hãy đăng nhập hoặc đặt lại mật khẩu.');
        setSuccess(true);
        setSubmittedEmail(body.email);
        setResendIn(60);
      } else {
        toast.info('Đã gửi yêu cầu', 'Vui lòng kiểm tra hộp thư email của bạn.');
        setSuccess(true);
        form.reset();
      }
    }
  }

  return (
    <div className="space-y-4">
      {kind === 'register' && success ? (
        <section aria-label="Chờ xác minh email" className="space-y-5 rounded-none border border-primary/30 bg-primary/5 p-5 sm:p-6">
          <div className="flex size-12 items-center justify-center rounded-none bg-primary/15 text-foreground"><MailCheck className="size-6" aria-hidden="true" /></div>
          <div role="status" className="space-y-2">
            <h3 className="text-xl font-bold tracking-tight">Kiểm tra email của bạn</h3>
            <p className="text-sm leading-relaxed text-muted-foreground">Nếu địa chỉ hợp lệ, liên kết xác minh sẽ được gửi đến <strong className="break-all text-foreground">{submittedEmail}</strong>.</p>
            <p className="text-sm leading-relaxed text-muted-foreground">Nếu email này đã có tài khoản (kể cả đăng nhập bằng Google), hãy đăng nhập bằng Google hoặc dùng “Quên mật khẩu” để đặt mật khẩu. Không có tài khoản thứ hai nào được tạo.</p>
          </div>
          <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed text-muted-foreground">
            <li>Mở thư từ SmartGym, kiểm tra cả thư mục thư rác.</li>
            <li>Mở liên kết và bấm xác nhận địa chỉ email.</li>
            <li>Đăng nhập để bắt đầu thiết lập kế hoạch tập.</li>
          </ol>
          <Button asChild className="h-11 w-full rounded-none"><Link href={'/dang-nhap?next=' + encodeURIComponent(safeReturnPath(next))}>Đến trang đăng nhập <ArrowRight className="size-4" aria-hidden="true" /></Link></Button>
          <Button type="button" variant="outline" disabled={command.pending || resendIn > 0} className="h-11 w-full rounded-none" onClick={async () => {
            if ((await command.send('/api/v1/auth/verification-requests', { email: submittedEmail })).ok) {
              setResendIn(60);
              toast.info('Đã gửi yêu cầu', 'Vui lòng kiểm tra email mới nhất trong hộp thư.');
            }
          }}>{command.pending ? 'Đang gửi…' : resendIn > 0 ? `Gửi lại sau ${resendIn} giây` : 'Gửi lại email xác minh'}</Button>
          <button type="button" disabled={command.pending} className="block w-full text-center text-sm font-medium underline underline-offset-4 disabled:opacity-50" onClick={() => { setSuccess(false); setFieldErrors({}); command.clearError(); }}>Nhập sai email? Đổi địa chỉ</button>
        </section>
      ) : (
      <form
        method="post"
        noValidate
        className="account-form space-y-4"
        onSubmit={submit}
        aria-busy={command.pending}
        onChange={event => {
          const name = event.target instanceof HTMLInputElement ? event.target.name : '';
          setFieldErrors(previous => { const next = { ...previous }; delete next[name]; return next; });
          command.clearError();
          setSuccess(false);
        }}
      >
        <Fields
          fields={settings.fields.map(field => field.name === 'email' && submittedEmail ? { ...field, value: submittedEmail } : field)}
          disabled={!command.ready || command.pending}
          fieldErrors={fieldErrors}
        />
        {kind === 'register' && <PasswordHelp />}
        <Button
          type="submit"
          disabled={!command.ready || command.pending}
          className="mt-2 h-11 w-full rounded-none bg-primary text-sm font-semibold text-primary-foreground transition-all hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-primary/40 cursor-pointer"
        >
          {command.pending ? 'Đang xử lý…' : settings.button}
        </Button>
      </form>
      )}

      {command.error && (
        <div
          role="alert"
          aria-label="Lỗi biểu mẫu"
          className="form-error flex items-start gap-2.5 rounded-none border border-destructive/25 bg-destructive/10 px-3.5 py-2.5 text-xs font-medium leading-relaxed text-destructive"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
          <div className="space-y-1">
            <p className="m-0">{command.error}</p>
            {command.errorCode === 'EMAIL_ALREADY_REGISTERED' && <p className="flex flex-wrap gap-3"><Link href={'/dang-nhap?next=' + encodeURIComponent(safeReturnPath(next))} className="font-semibold underline underline-offset-4">Đăng nhập</Link><Link href="/quen-mat-khau" className="font-semibold underline underline-offset-4">Quên mật khẩu?</Link></p>}
            {command.errorCode === 'EMAIL_UNVERIFIED' && (
              <p className="m-0">
                <Link href="/xac-minh-email" className="font-semibold text-red-800 underline">
                  Xác minh hoặc gửi lại email
                </Link>
              </p>
            )}
            {command.errorCode === 'UNAUTHENTICATED' && (
              <p className="m-0">
                <Link href="/dang-nhap" className="font-semibold text-red-800 underline">
                  Đăng nhập lại
                </Link>
              </p>
            )}
          </div>
        </div>
      )}

      {success && kind !== 'register' && (
        <div
          role="status"
          className="form-success flex items-start gap-2.5 rounded-none border border-emerald-500/20 bg-emerald-50/80 px-3.5 py-2.5 text-xs font-medium leading-relaxed text-emerald-800"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
          <p className="m-0">
            Nếu địa chỉ hợp lệ, liên kết sẽ được gửi đến hộp thư của bạn. Hãy kiểm tra cả thư mục thư rác.
          </p>
        </div>
      )}
    </div>
  );
}

/** `fallback` (e.g. the resend form) is shown only until the link has been used successfully. */
export function ActionTokenForm({ kind, fallback }: { kind: 'verify' | 'reset'; fallback?: ReactNode }) {
  const command = useCommand();
  const [token, setToken] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [success, setSuccess] = useState(false);
  const [mismatch, setMismatch] = useState('');

  useEffect(() => {
    function readActionLink() {
      const url = new URL(window.location.href);
      const value = new URLSearchParams(url.hash.slice(1)).get('token');
      if (value && /^[A-Za-z0-9_-]{43}$/.test(value)) {
        setToken(value);
        setSuccess(false);
        setMismatch('');
        command.clearError();
      }
      url.hash = '';
      url.searchParams.delete('token');
      window.history.replaceState(window.history.state, '', url.pathname + url.search);
      setLoaded(true);
    }
    readActionLink();
    window.addEventListener('hashchange', readActionLink);
    window.addEventListener('popstate', readActionLink);
    return () => {
      window.removeEventListener('hashchange', readActionLink);
      window.removeEventListener('popstate', readActionLink);
    };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMismatch('');
    const values = new FormData(event.currentTarget);
    const password = String(values.get('newPassword') ?? '');
    if (kind === 'reset') {
      const message = fieldError({ ...newPassword, label: 'Mật khẩu mới' }, password);
      if (message) { setMismatch(message); return; }
    }
    if (kind === 'reset' && password !== values.get('confirmPassword')) {
      setMismatch('Mật khẩu chưa khớp nhau.');
      return;
    }
    const body: Record<string, string> =
      kind === 'verify' ? { token } : { token, newPassword: password };
    if (
      (await command.send('/api/v1/auth/' + (kind === 'verify' ? 'verify-email' : 'password-reset'), body)).ok
    ) {
      setToken('');
      setSuccess(true);
    }
  }

  if (!loaded) {
    return (
      <p role="status" className="rounded-none bg-muted px-3.5 py-2.5 text-xs font-medium text-muted-foreground">
        Đang đọc liên kết…
      </p>
    );
  }

  if (success) {
    return (
      <div
        role="status"
        className="space-y-3 rounded-none border border-emerald-500/20 bg-emerald-50/80 p-4 text-sm text-emerald-900"
      >
        <div className="flex items-center gap-2 font-semibold">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
          <span>
            {kind === 'verify'
              ? 'Email đã được xác minh.'
              : 'Mật khẩu đã được đặt lại. Các phiên cũ đã kết thúc.'}
          </span>
        </div>
        <Button asChild size="sm" className="rounded-none bg-[#171a20] text-white hover:bg-black">
          <Link href="/dang-nhap" className="no-underline">
            Đăng nhập để tiếp tục
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {!token ? (
        <div className="rounded-none bg-muted px-3.5 py-3 text-xs leading-relaxed text-muted-foreground">
          Chưa có liên kết hợp lệ. Hãy mở liên kết từ email mới nhất hoặc yêu cầu gửi lại bên dưới.
        </div>
      ) : (
        <form
          key={token}
          method="post"
          noValidate
          className="account-form space-y-4"
          onSubmit={submit}
          aria-busy={command.pending}
        >
          {kind === 'reset' && (
            <>
              <Fields
                fields={[
                  { ...newPassword, name: 'newPassword', label: 'Mật khẩu mới' },
                  { ...newPassword, name: 'confirmPassword', label: 'Nhập lại mật khẩu mới' },
                ]}
              />
              <PasswordHelp />
            </>
          )}
          <Button
            type="submit"
            disabled={command.pending}
            className="h-11 w-full rounded-none bg-[#171a20] text-[14px] font-semibold text-white hover:bg-black"
          >
            {command.pending
              ? 'Đang xử lý…'
              : kind === 'verify'
                ? 'Xác nhận địa chỉ email'
                : 'Đặt lại mật khẩu'}
          </Button>
        </form>
      )}

      {(command.error || mismatch) && (
        <div
          role="alert"
          aria-label="Lỗi biểu mẫu"
          className="form-error flex items-start gap-2.5 rounded-none border border-red-500/20 bg-red-50/80 px-3.5 py-2.5 text-xs font-medium text-red-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
          <span>{mismatch || command.error}</span>
        </div>
      )}

      {kind === 'reset' && (
        <p className="text-center text-xs text-muted-foreground">
          <Link href="/quen-mat-khau" className="font-semibold text-foreground underline-offset-4 hover:underline">
            Yêu cầu liên kết đặt lại mới
          </Link>
        </p>
      )}
      {fallback}
    </div>
  );
}

export function ProfileForm({ displayName, timeZone }: { displayName: string; timeZone: string }) {
  const command = useCommand();
  const router = useRouter();
  const [success, setSuccess] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSuccess(false);
    const values = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    const name = event.currentTarget.elements.namedItem('displayName') as HTMLInputElement | null;
    if (name && !values.displayName.trim()) {
      name.setCustomValidity('Tên hiển thị không được chỉ gồm khoảng trắng.');
      name.reportValidity();
      return;
    }
    values.displayName = values.displayName.trim();
    values.timeZone = values.timeZone.trim();
    if ((await command.send('/api/v1/me', values, 'PATCH')).ok) {
      setSuccess(true);
      window.dispatchEvent(new Event('smartgym:auth-changed'));
      router.refresh();
    }
  }

  return (
    <div className="space-y-4">
      <form
        method="post"
        className="account-form space-y-4"
        onSubmit={submit}
        aria-busy={command.pending}
        onChange={event => {
          if (event.target instanceof HTMLInputElement) event.target.setCustomValidity('');
          setSuccess(false);
          command.clearError();
        }}
      >
        <Fields
          disabled={!command.ready || command.pending}
          fields={[{ name: 'displayName', label: 'Tên hiển thị', value: displayName, autoComplete: 'name' }]}
        />
        <TimeZoneSelect value={timeZone} disabled={!command.ready || command.pending} />
        <Button type="submit" disabled={!command.ready || command.pending} className="w-full sm:w-auto">
          {command.pending ? 'Đang lưu…' : 'Lưu hồ sơ'}
        </Button>
      </form>
      {command.error && (
        <p role="alert" aria-label="Lỗi biểu mẫu" className="rounded-none bg-red-50 px-3 py-2 text-sm font-medium text-red-700 dark:bg-red-950/60 dark:text-red-300">
          {command.errorCode === 'VALIDATION_ERROR'
            ? 'Tên hiển thị cần từ 1 đến 120 ký tự và múi giờ phải chọn trong danh sách.'
            : command.error}
        </p>
      )}
      <div role="status">
        {success && (
          <p className="flex items-center gap-2 rounded-none bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
            <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" /> Đã lưu hồ sơ.
          </p>
        )}
      </div>
    </div>
  );
}

const PREFERRED_ZONES = ['Asia/Ho_Chi_Minh', 'Asia/Bangkok', 'Asia/Singapore', 'Asia/Tokyo', 'Europe/London', 'America/New_York', 'UTC'];

function zoneOffset(zone: string) {
  try {
    return new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'shortOffset' })
      .formatToParts(new Date()).find(part => part.type === 'timeZoneName')?.value ?? '';
  } catch { return ''; }
}

/** IANA time-zone picker: the API only accepts IANA ids, so the user picks instead of typing one. */
function TimeZoneSelect({ value, disabled }: { value: string; disabled: boolean }) {
  const [zones, setZones] = useState<string[]>(() => Array.from(new Set([value, ...PREFERRED_ZONES])));
  const [browserZone, setBrowserZone] = useState('');
  useEffect(() => {
    const supported = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [];
    setZones(Array.from(new Set([value, ...PREFERRED_ZONES, ...supported])));
    setBrowserZone(Intl.DateTimeFormat().resolvedOptions().timeZone ?? '');
  }, [value]);
  const label = (zone: string) => `${zone === 'Asia/Ho_Chi_Minh' ? 'Việt Nam — ' : ''}${zone.replace(/_/g, ' ')}${zoneOffset(zone) ? ` (${zoneOffset(zone)})` : ''}`;
  return (
    <div className="space-y-1.5">
      <label htmlFor="field-timeZone" className="text-[13px] font-semibold text-foreground/90">Múi giờ</label>
      <Dropdown id="field-timeZone" name="timeZone" required disabled={disabled} defaultValue={value} ariaDescribedBy="field-timeZone-help"
        options={[
          ...zones.filter(zone => PREFERRED_ZONES.includes(zone) || zone === value).map(zone => ({ value: zone, label: label(zone), group: 'Thường dùng' })),
          ...zones.filter(zone => !PREFERRED_ZONES.includes(zone) && zone !== value).map(zone => ({ value: zone, label: label(zone), group: 'Tất cả múi giờ' })),
        ]} />
      <p id="field-timeZone-help" className="text-sm text-muted-foreground">
        Dùng để hiển thị giờ lịch tập và nhắc nhở.{browserZone && browserZone !== value ? ` Thiết bị của bạn đang ở ${browserZone.replace(/_/g, ' ')}.` : ''}
      </p>
    </div>
  );
}

export function LogoutButton() {
  const command = useCommand();
  return (
    <div className="inline-flex flex-col items-end gap-1">
      <Button
        type="button"
        variant="secondary"
        size="sm"
        disabled={!command.ready || command.pending}
        onClick={async () => {
          if ((await command.send('/api/v1/auth/logout', {})).ok) {
            window.location.replace('/dang-nhap');
          }
        }}
      >
        <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{command.pending ? 'Đang đăng xuất…' : 'Đăng xuất'}</span>
      </Button>
      {command.error && (
        <p role="alert" aria-label="Lỗi biểu mẫu" className="text-xs text-red-600">
          {command.error}
        </p>
      )}
    </div>
  );
}

