'use client';

import { toast as sonnerToast } from 'sonner';

export type ToastType = 'success' | 'error' | 'info' | 'warning';

export const toast = {
  success: (title: string, description?: string) =>
    sonnerToast.success(title, description ? { description } : undefined),
  error: (title: string, description?: string) =>
    sonnerToast.error(title, description ? { description } : undefined),
  info: (title: string, description?: string) =>
    sonnerToast.info(title, description ? { description } : undefined),
  warning: (title: string, description?: string) =>
    sonnerToast.warning(title, description ? { description } : undefined),
};
