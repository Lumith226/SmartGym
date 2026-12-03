'use client';

import * as React from 'react';
import { usePathname } from 'next/navigation';
import { Sidebar } from './sidebar';
import { Footer } from './footer';
import { BoostcampMotionObserver } from './boostcamp-motion';

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isAdmin = pathname === '/admin' || pathname.startsWith('/admin/');
  const isChat = pathname === '/hoi-dap' || pathname.startsWith('/hoi-dap');
  const isPoseRoom = pathname === '/app/tap-ai';
  const isHome = pathname === '/';
  const isStudio =
    pathname === '/bai-tap' ||
    pathname.startsWith('/bai-tap/') ||
    pathname === '/ke-hoach-tap' ||
    pathname === '/ban-do-co-the' ||
    pathname === '/app';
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
      <div className="fixed inset-0 flex h-dvh max-h-dvh w-full flex-col overflow-hidden bg-background">
        <BoostcampMotionObserver />
        <Sidebar />
        <main id="noi-dung-chinh" tabIndex={-1} className="relative flex min-h-0 min-w-0 flex-1 overflow-hidden">
          {children}
        </main>
      </div>
    );
  }

  if (isHome) {
    return (
      <div className="flex min-h-dvh flex-col bg-background">
        <BoostcampMotionObserver />
        <Sidebar />
        <main id="noi-dung-chinh" tabIndex={-1} className="w-full flex-1">
          {children}
        </main>
        <Footer />
      </div>
    );
  }

  if (isStudio) {
    return (
      <div className="flex min-h-dvh w-full flex-col bg-background">
        <BoostcampMotionObserver />
        <Sidebar />
        <main id="noi-dung-chinh" tabIndex={-1} className="flex min-w-0 flex-1 flex-col bg-background">
          {children}
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <BoostcampMotionObserver />
      <Sidebar />
      <main
        id="noi-dung-chinh"
        tabIndex={-1}
        className="w-full flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-10"
      >
        {children}
      </main>
      <Footer />
    </div>
  );
}
