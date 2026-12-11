'use client';

import type { ReactNode } from 'react';
import { cn } from '../lib/utils';
import { usePathname } from 'next/navigation';
import { Sidebar } from './sidebar';
import { Footer } from './footer';

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isAdmin = pathname === '/admin' || pathname.startsWith('/admin/');
  const isChat = pathname === '/hoi-dap' || pathname.startsWith('/hoi-dap');
  const isPoseRoom = pathname === '/app/tap-ai';
  // These pages already supply their own content gutters.
  const hasPageLayout = pathname === '/' ||
    pathname === '/app' || pathname.startsWith('/app/') ||
    pathname === '/ke-hoach-tap' || pathname.startsWith('/ke-hoach-tap/') ||
    pathname === '/bai-tap' || pathname.startsWith('/bai-tap/') ||
    pathname === '/ban-do-co-the' ||
    pathname === '/ket-qua-tap' || pathname.startsWith('/ket-qua-tap/') ||
    pathname === '/cong-cu';
  const isAuth =
    pathname === '/dang-nhap' ||
    pathname === '/dang-ky' ||
    pathname === '/quen-mat-khau' ||
    pathname === '/dat-lai-mat-khau' ||
    pathname === '/xac-minh-email' ||
    pathname === '/app/bat-dau';

  if (isAdmin || isAuth) {
    return (
      <main id="noi-dung-chinh" tabIndex={-1} className="min-h-dvh w-full bg-background">
        {children}
      </main>
    );
  }

  if (isChat || isPoseRoom) {
    return (
      <div className="fixed inset-0 flex h-dvh max-h-dvh w-full flex-col overflow-hidden bg-background pt-[70px]">
        <Sidebar />
        <main id="noi-dung-chinh" tabIndex={-1} className={cn('relative flex min-h-0 min-w-0 flex-1 overflow-hidden', isChat && 'mx-auto w-full max-w-(--content-max)', isPoseRoom && 'w-full')}>
          {children}
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <Sidebar />
      <main id="noi-dung-chinh" tabIndex={-1} className="flex w-full min-w-0 flex-1 flex-col pt-[70px]">
        {/* One white sheet on the grey page, shared by every screen. */}
        <div className={cn('mx-auto flex w-full max-w-(--content-max) min-w-0 flex-1 flex-col', pathname !== '/' && 'bg-card', !hasPageLayout && 'px-3 py-3 sm:px-6 sm:py-6')}>
          {children}
        </div>
      </main>
      <Footer />
    </div>
  );
}
