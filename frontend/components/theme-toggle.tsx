'use client';

import * as React from 'react';
import { Moon, Sun } from 'lucide-react';
import { THEME_STORAGE_KEY } from '../lib/theme';
import { cn } from '../lib/utils';
type ThemeMode = 'light' | 'dark';

export function ThemeToggle({ className, withTooltip = false }: {
  className?: string;
  withTooltip?: boolean;
}) {
  const [mode, setMode] = React.useState<ThemeMode>('light');

  React.useEffect(() => {
    setMode(document.documentElement.classList.contains('dark') ? 'dark' : 'light');
  }, []);

  function update(next: string) {
    if (next !== 'light' && next !== 'dark') return;
    setMode(next);
    document.documentElement.classList.toggle('dark', next === 'dark');
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {}
  }

  const Icon = mode === 'dark' ? Moon : Sun;
  const next = mode === 'dark' ? 'light' : 'dark';
  const label = next === 'light' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối';
  return (
    <button type="button" aria-label={label} title={withTooltip ? label : undefined}
      onClick={() => update(next)}
      className={cn('inline-flex size-10 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring', className)}>
      <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
    </button>
  );
}
