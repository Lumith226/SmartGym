'use client';
import { useEffect, useRef, useState } from 'react';
import { message, workout, WorkoutError } from './api';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '../../components/ui/alert-dialog';
import { confirmDialog } from '../../components/ui/confirm-dialog';

export function useResource<T>(path: string) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ data: T; etag: string | null }>();
  const [error, setError] = useState<unknown>();
  useEffect(() => {
    const c = new AbortController();
    setResult(undefined);
    setError(undefined);
    if (!path) return; // nothing to load
    workout<T>(path, { signal: c.signal })
      .then((value) => {
        if (!c.signal.aborted) setResult(value);
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(e);
      });
    return () => c.abort();
  }, [path, attempt]);
  return { ...result, error, retry: () => setAttempt((x) => x + 1) };
}

export function Feedback({ error, retry }: { error: unknown; retry?: () => void }) {
  return (
    <div className="workout-feedback">
      <p role="alert" aria-label="Lỗi tập luyện">
        {message(error)}
      </p>
      {error instanceof WorkoutError && error.status === 401 && (
        <p>
          <a href="/dang-nhap">Đăng nhập lại</a>
        </p>
      )}
      {retry && (
        <button type="button" className="cms-secondary" onClick={retry}>
          Thử tải lại
        </button>
      )}
    </div>
  );
}

export function useUnsaved(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const leave = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    const click = (e: MouseEvent) => {
      const a = (e.target as Element)?.closest?.('a');
      if (!a || a.target === '_blank' || a.getAttribute('href')?.startsWith('#')) return;
      if (!a.href) return;
      e.preventDefault();
      e.stopPropagation();
      void confirmDialog({
        title: 'Rời khỏi trang này?',
        description: 'Bạn có thay đổi chưa lưu. Nếu rời đi, các thay đổi này sẽ bị bỏ qua.',
        confirmLabel: 'Rời trang',
        cancelLabel: 'Ở lại',
        variant: 'destructive',
      }).then((ok) => {
        if (ok) window.location.assign(a.href);
      });
    };
    window.addEventListener('beforeunload', leave);
    document.addEventListener('click', click, true);
    return () => {
      window.removeEventListener('beforeunload', leave);
      document.removeEventListener('click', click, true);
    };
  }, [dirty]);
}

export function useCreateKey() {
  const ref = useRef<{ body: string; key: string } | null>(null);
  return (body: object) => {
    const text = JSON.stringify(body);
    if (ref.current?.body !== text) ref.current = { body: text, key: crypto.randomUUID() };
    return ref.current.key;
  };
}

export function Confirm({
  label,
  description,
  onConfirm,
  disabled = false,
}: {
  label: string;
  description: string;
  onConfirm: () => Promise<void>;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>();

  return (
    <>
      <button
        type="button"
        className="cms-secondary"
        disabled={disabled}
        onClick={() => {
          setError(undefined);
          setOpen(true);
        }}
      >
        {label}
      </button>
      <AlertDialog
        open={open}
        onOpenChange={(next) => {
          if (!pending) setOpen(next);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{label}</AlertDialogTitle>
            <AlertDialogDescription>{description}</AlertDialogDescription>
          </AlertDialogHeader>
          {!!error && <Feedback error={error} />}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Quay lại</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={pending}
              onClick={async () => {
                if (pending) return;
                setPending(true);
                setError(undefined);
                try {
                  await onConfirm();
                  setOpen(false);
                } catch (e) {
                  setError(e);
                } finally {
                  setPending(false);
                }
              }}
            >
              {pending ? 'Đang xử lý…' : 'Xác nhận'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
