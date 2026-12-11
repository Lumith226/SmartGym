'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Bell, LogIn, LogOut, Shield, TrendingUp, User, UserPlus } from 'lucide-react';
import { useUiStore } from '../lib/ui-store';
import { cn } from '../lib/utils';

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
  roles: string[];
  timeZone?: string;
  createdAt?: string;
}

function useHeaderProfile(refreshSignal?: boolean) {
  const [profile, setProfile] = React.useState<UserProfile | null>(null);

  const fetchProfile = React.useCallback(() => {
    fetch('/api/v1/me', {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      credentials: 'include',
    })
      .then(async res => {
        if (res.ok) {
          setProfile((await res.json()) as UserProfile);
        } else {
          setProfile(null);
        }
      })
      .catch(() => {
        setProfile(null);
      });
  }, []);

  React.useEffect(() => {
    fetchProfile();
    const handleAuthChange = () => fetchProfile();
    window.addEventListener('smartgym:auth-changed', handleAuthChange);
    return () => window.removeEventListener('smartgym:auth-changed', handleAuthChange);
  }, [fetchProfile]);

  React.useEffect(() => {
    if (refreshSignal) fetchProfile();
  }, [refreshSignal, fetchProfile]);

  return profile;
}

function getInitials(profile: UserProfile | null): string | null {
  if (!profile?.displayName) return profile ? 'SG' : null;
  const parts = profile.displayName
    .split(/\s+/)
    .map(part => part.replace(/[^\p{L}\p{N}]/gu, ''))
    .filter(Boolean);
  if (!parts.length) return 'SG';
  if (parts.length >= 2) return (Array.from(parts[0])[0] + Array.from(parts[parts.length - 1])[0]).toUpperCase();
  return Array.from(parts[0]).slice(0, 2).join('').toUpperCase();
}

interface UserMenuProps {
  align?: 'side' | 'bottom';
  className?: string;
}

/** Circular avatar trigger button in the header; opens the unified Apple-style AccountCurtain. */
export function UserMenu({ className }: UserMenuProps) {
  const { activePanel, togglePanel } = useUiStore();
  const open = activePanel === 'account';
  const profile = useHeaderProfile(open);
  const initials = React.useMemo(() => getInitials(profile), [profile]);
  const displayName = profile?.displayName || (profile ? 'Người tập' : 'Đăng nhập / Đăng ký');

  return (
    <div className={cn('relative inline-flex', className)}>
      <button
        type="button"
        onClick={() => togglePanel('account')}
        aria-label="Tài khoản và cài đặt"
        aria-expanded={open}
        title={displayName}
        className={cn(
          'group relative flex size-9 cursor-pointer items-center justify-center rounded-full bg-primary text-[12px] font-bold tracking-tight text-primary-foreground transition-shadow focus:outline-none focus-visible:ring-2 focus-visible:ring-foreground/30',
          open && 'ring-2 ring-foreground/40 ring-offset-2 ring-offset-background',
        )}
      >
        <span>{initials || 'SG'}</span>
      </button>
    </div>
  );
}

/** Full-width Apple-style frosted curtain for the Account panel (rendered inside <header>). */
export function AppleAccountCurtain() {
  const pathname = usePathname();
  const { activePanel, closePanels } = useUiStore();
  const open = activePanel === 'account';
  const profile = useHeaderProfile(open);
  const [loggingOut, setLoggingOut] = React.useState(false);

  React.useEffect(() => {
    if (open) closePanels();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  React.useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        closePanels();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, closePanels]);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch('/api/v1/auth/logout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-SmartGym-CSRF': '1' },
        body: '{}',
      });
    } catch {
      // ignore network error on logout
    }
    closePanels();
    window.location.replace('/dang-nhap');
  }

  const isLoggedIn = Boolean(profile);
  const isAdmin = Boolean(profile?.roles?.includes('ADMIN'));
  const initials = React.useMemo(() => getInitials(profile), [profile]);
  const displayName = profile?.displayName || (isLoggedIn ? 'Người tập' : 'Khách');
  const subtitle = profile?.email || (isLoggedIn ? 'Thành viên SmartGym' : 'Đăng nhập để đồng bộ lịch tập và tiến độ');

  const accountLinks = isLoggedIn
    ? [
        { href: '/app/ho-so', label: 'Hồ sơ cá nhân', icon: User },
        { href: '/app/tien-do', label: 'Tiến độ tập luyện', icon: TrendingUp },
        { href: '/app/cai-dat/thong-bao', label: 'Cài đặt thông báo', icon: Bell },
        ...(isAdmin ? [{ href: '/admin', label: 'Trang quản trị', icon: Shield }] : []),
      ]
    : [
        { href: '/dang-nhap', label: 'Đăng nhập', icon: LogIn },
        { href: '/dang-ky', label: 'Đăng ký tài khoản', icon: UserPlus },
      ];

  return (
    <>
      {/* Invisible layer: a click outside the box closes it. */}
      <div aria-hidden="true" onClick={closePanels}
        className={cn('fixed inset-x-0 top-[70px] bottom-0 z-40', open ? 'pointer-events-auto' : 'pointer-events-none')} />

      <div role="dialog" aria-label="Tài khoản và cài đặt" aria-hidden={!open}
        className={cn(
          'absolute top-[70px] right-[max(0.75rem,calc((100%-var(--content-max))/2))] z-50 w-[min(20rem,calc(100vw-1.5rem))] max-h-[calc(100dvh-80px)] overflow-y-auto border border-border bg-card shadow-lg',
          open ? 'pointer-events-auto visible' : 'pointer-events-none invisible',
        )}>
        <div className="flex items-center gap-3 bg-muted p-4">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">
            {initials || <User size={18} aria-hidden="true" />}
          </div>
          <div className="min-w-0">
            <p className="flex items-center gap-2">
              <span className="truncate font-display text-2xl leading-none text-foreground uppercase">{displayName}</span>
              {isAdmin && <span className="bg-primary px-1.5 py-0.5 text-[12px] font-bold text-primary-foreground uppercase">Admin</span>}
            </p>
            <p className="truncate text-xs text-muted-foreground">{subtitle}</p>
          </div>
        </div>
        <ul className="divide-y divide-border">
          {accountLinks.map((item) => {
            const active = pathname === item.href || pathname.startsWith(item.href + '/');
            const Icon = item.icon;
            return (
              <li key={item.href}>
                <Link href={item.href} tabIndex={open ? 0 : -1} onClick={closePanels} aria-current={active ? 'page' : undefined}
                  className={cn('flex min-h-11 items-center gap-3 px-4 py-2.5 no-underline hover:bg-muted', active ? 'font-semibold text-primary-ink' : 'text-foreground')}>
                  <Icon size={16} aria-hidden="true" className="shrink-0 text-muted-foreground" />
                  <span className="truncate">{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
        {isLoggedIn && (
          <button type="button" disabled={loggingOut} tabIndex={open ? 0 : -1} onClick={() => void handleLogout()}
            className="flex min-h-11 w-full cursor-pointer items-center gap-3 border-t border-border px-4 py-2.5 text-left text-destructive hover:bg-muted disabled:opacity-50">
            <LogOut size={16} aria-hidden="true" />
            <span>{loggingOut ? 'Đang đăng xuất...' : 'Đăng xuất'}</span>
          </button>
        )}
      </div>
    </>
  );
}
