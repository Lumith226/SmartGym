'use client';

import { useState, type ReactNode } from 'react';
import { Button } from '../../components/ui/button';

export function GoogleButton({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  const [pending, setPending] = useState(false);

  // The Gateway runs the OAuth flow (ADR 0031) and redirects back to /app or /dang-nhap?google=...
  function start() {
    setPending(true);
    window.location.assign('/api/auth/google');
  }

  return (
    <Button
      type="button"
      disabled={!enabled || pending}
      aria-busy={pending}
      onClick={start}
      variant="outline"
      className="h-11 w-full gap-2.5 rounded-xl border border-border bg-card text-xs font-semibold text-foreground transition-all hover:border-primary/40 hover:bg-accent"
    >
      {children}
    </Button>
  );
}
