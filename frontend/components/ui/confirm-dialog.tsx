'use client';

import * as React from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from './alert-dialog';

export interface ConfirmDialogOptions {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'default' | 'destructive';
}

interface PendingConfirm extends ConfirmDialogOptions {
  resolve: (confirmed: boolean) => void;
}

type Listener = (item: PendingConfirm) => void;
const listeners = new Set<Listener>();

/**
 * Global Shadcn UI AlertDialog confirmation helper.
 * Replaces native `window.confirm(...)` across the entire app.
 */
export function confirmDialog(options: ConfirmDialogOptions | string): Promise<boolean> {
  const normalized: ConfirmDialogOptions =
    typeof options === 'string' ? { title: 'Xác nhận thao tác', description: options } : options;

  if (listeners.size === 0) {
    return Promise.resolve(false);
  }

  return new Promise<boolean>((resolve) => {
    const entry: PendingConfirm = { ...normalized, resolve };
    const first = listeners.values().next().value;
    if (first) first(entry);
  });
}

export function ConfirmDialogHost() {
  const [queue, setQueue] = React.useState<PendingConfirm[]>([]);
  const current = queue[0] ?? null;
  const settledRef = React.useRef<PendingConfirm | null>(null);

  React.useEffect(() => {
    const enqueue: Listener = (item) => {
      setQueue((prev) => [...prev, item]);
    };
    listeners.add(enqueue);
    return () => {
      listeners.delete(enqueue);
    };
  }, []);

  const settle = React.useCallback((confirmed: boolean) => {
    setQueue((prev) => {
      const [head, ...rest] = prev;
      if (head && settledRef.current !== head) {
        settledRef.current = head;
        head.resolve(confirmed);
      }
      return rest;
    });
  }, []);

  return (
    <AlertDialog
      open={current !== null}
      onOpenChange={(open) => {
        if (!open) settle(false);
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{current?.title ?? ''}</AlertDialogTitle>
          {current?.description && (
            <AlertDialogDescription>{current.description}</AlertDialogDescription>
          )}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={() => settle(false)}>
            {current?.cancelLabel ?? 'Hủy'}
          </AlertDialogCancel>
          <AlertDialogAction
            variant={current?.variant ?? 'default'}
            onClick={() => settle(true)}
          >
            {current?.confirmLabel ?? 'Xác nhận'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
