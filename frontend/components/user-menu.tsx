'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Bell, LogIn, LogOut, Shield, TrendingUp, User, UserPlus, X } from 'lucide-react';
import { CONTENT_WIDTH } from './layout-width';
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
          'group relative flex size-9 cursor-pointer items-center justify-center rounded-full text-[11px] font-bold tracking-tight transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-foreground/30',
          'border border-border bg-muted text-foreground hover:border-foreground/30 dark:border-white/15 dark:bg-[#1f1f1f] dark:text-[#f3f1ec] dark:hover:border-white/30',
          open && 'border-foreground/40 bg-muted/90 dark:border-white/40',
        )}
      >
        {open ? <X size={15} aria-hidden="true" /> : <span>{initials || 'SG'}</span>}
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
      {/* Full-screen blurred backdrop */}
      <div
        aria-hidden="true"
        onClick={closePanels}
        className={cn(
          'fixed inset-x-0 top-[52px] bottom-0 z-40 bg-black/15 backdrop-blur-[2px] transition-opacity duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] dark:bg-black/40',
          open ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0',
        )}
      />

      {/* Unified Compact Account Dropdown */}
      <div
        role="dialog"
        aria-label="Tài khoản và cài đặt"
        aria-modal="true"
        aria-hidden={!open}
        className={cn(
          'absolute inset-x-0 top-[52px] z-50 grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]',
          open ? 'pointer-events-auto grid-rows-[1fr] opacity-100' : 'pointer-events-none grid-rows-[0fr] opacity-0',
        )}
      >
        <div className="overflow-hidden border-b border-border/70 bg-card/82 shadow-[0_14px_32px_-10px_rgba(0,0,0,0.14)] backdrop-blur-xl dark:border-white/[0.08] dark:bg-[#141416]/85 dark:shadow-[0_18px_40px_-10px_rgba(0,0,0,0.6)]">
          <div
            className={cn(
              CONTENT_WIDTH,
              'py-4 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]',
              open ? 'translate-y-0' : '-translate-y-2',
            )}
          >
            {/* Compact Identity Header Row */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/[0.06] pb-3.5 dark:border-white/[0.08]">
              <div className="flex items-center gap-3">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-full border border-border/80 bg-muted text-xs font-bold text-foreground dark:border-white/15 dark:bg-white/10">
                  {initials || <User size={16} aria-hidden="true" />}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-semibold tracking-tight text-foreground">
                      {displayName}
                    </span>
                    {isAdmin && (
                      <span className="rounded-full bg-[#fcc100]/20 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-[#fcc100]">
                        Admin
                      </span>
                    )}
                  </div>
                  <p className="truncate text-xs text-muted-foreground">{subtitle}</p>
                </div>
              </div>

              {isLoggedIn && (
                <button
                  type="button"
                  disabled={loggingOut}
                  tabIndex={open ? 0 : -1}
                  onClick={() => void handleLogout()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-[13px] font-medium text-red-600 transition-colors hover:bg-red-500/10 disabled:opacity-50 dark:text-red-400"
                >
                  <LogOut size={14} aria-hidden="true" />
                  <span>{loggingOut ? 'Đang đăng xuất...' : 'Đăng xuất'}</span>
                </button>
              )}
            </div>

            {/* Compact Horizontal Cards matching Tập luyện / Khám phá */}
            <div className="mt-3.5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {accountLinks.map((item) => {
                const active = pathname === item.href || pathname.startsWith(item.href + '/');
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    tabIndex={open ? 0 : -1}
                    onClick={closePanels}
                    className={cn(
                      'group flex items-center gap-2.5 rounded-xl px-3 py-2.5 no-underline transition-all duration-200 ease-out hover:scale-[1.015]',
                      active
                        ? 'bg-primary/15 ring-1 ring-primary/40'
                        : 'bg-black/[0.03] hover:bg-black/[0.06] dark:bg-white/[0.04] dark:hover:bg-white/[0.08]',
                    )}
                  >
                    <span
                      className={cn(
                        'inline-flex size-7 shrink-0 items-center justify-center rounded-lg transition-colors',
                        active
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-white/80 text-foreground/80 shadow-xs dark:bg-white/[0.08] dark:text-foreground',
                      )}
                    >
                      <Icon size={15} aria-hidden="true" />
                    </span>
                    <span className="truncate text-[13px] font-semibold leading-none text-foreground">
                      {item.label}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
