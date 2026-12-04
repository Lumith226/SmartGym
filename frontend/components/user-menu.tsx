'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Activity,
  Bell,
  LogIn,
  LogOut,
  Search,
  Settings,
  Sparkles,
  User,
  UserPlus,
} from 'lucide-react';
import { useUiStore } from '../lib/ui-store';
import { cn } from '../lib/utils';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './ui/dropdown-menu';

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
  roles: string[];
  timeZone?: string;
  createdAt?: string;
}

interface UserMenuProps {
  align?: 'side' | 'bottom';
  className?: string;
}

export function UserMenu({ align = 'side', className }: UserMenuProps) {
  const pathname = usePathname();
  const { setSearchOpen } = useUiStore();
  const [open, setOpen] = React.useState(false);
  const [profile, setProfile] = React.useState<UserProfile | null>(null);
  const [loggingOut, setLoggingOut] = React.useState(false);

  const fetchProfile = React.useCallback(() => {
    fetch('/api/v1/me', {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      credentials: 'include',
    })
      .then(async res => {
        if (res.ok) {
          const data = (await res.json()) as UserProfile;
          setProfile(data);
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
    return () => {
      window.removeEventListener('smartgym:auth-changed', handleAuthChange);
    };
  }, [fetchProfile]);

  React.useEffect(() => {
    setOpen(false);
  }, [pathname]);

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen);
    if (nextOpen) {
      fetchProfile();
    }
  }

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch('/api/v1/auth/logout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-SmartGym-CSRF': '1',
        },
        body: '{}',
      });
    } catch {
      // Bỏ qua lỗi mạng khi logout
    }
    setOpen(false);
    window.location.replace('/dang-nhap');
  }

  const isLoggedIn = Boolean(profile);
  const displayName = profile?.displayName || (isLoggedIn ? 'Người tập' : 'Khách');
  const userRole = profile?.roles?.includes('ADMIN')
    ? 'Quản trị viên'
    : isLoggedIn
      ? 'Thành viên'
      : 'Chưa đăng nhập';

  const initials = React.useMemo(() => {
    if (!profile?.displayName) return isLoggedIn ? 'SG' : null;
    // Initials come from letters/digits only, so "<b>x</b> 💪 Nguyễn" does not render "<N".
    const parts = profile.displayName.split(/\s+/).map(part => part.replace(/[^\p{L}\p{N}]/gu, '')).filter(Boolean);
    if (!parts.length) return 'SG';
    if (parts.length >= 2) return (Array.from(parts[0])[0] + Array.from(parts[parts.length - 1])[0]).toUpperCase();
    return Array.from(parts[0]).slice(0, 2).join('').toUpperCase();
  }, [profile?.displayName, isLoggedIn]);

  return (
    <div className={cn('relative inline-flex', className)}>
      <DropdownMenu open={open} onOpenChange={handleOpenChange}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label="Tài khoản và cài đặt"
            title={isLoggedIn ? displayName : 'Đăng nhập / Đăng ký'}
            className={cn(
              'group relative flex h-[34px] w-[34px] cursor-pointer items-center justify-center rounded-full text-[11px] font-bold tracking-tight transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#fcc100] shadow-xs hover:scale-105',
              'bg-muted text-foreground border border-border hover:border-[#fcc100] dark:bg-[#1f1f1f] dark:text-[#f3f1ec] dark:border-white/15 dark:hover:border-[#fcc100]',
              open && 'ring-2 ring-[#fcc100] scale-105',
            )}
          >
            <span>{initials || 'SG'}</span>
          </button>
        </DropdownMenuTrigger>

        <DropdownMenuContent
          side={align === 'side' ? 'right' : 'bottom'}
          align="end"
          sideOffset={12}
          className="w-[268px] rounded-[10px] border border-border bg-popover/98 p-2 text-popover-foreground shadow-2xl backdrop-blur-xl dark:border-white/[0.1] dark:bg-[#141413]/98"
        >
          <div className="flex items-center gap-3 px-3 py-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] bg-[#fcc100] font-display text-xs font-black text-black shadow-xs">
              {initials || <User size={16} aria-hidden="true" />}
            </div>
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-[13.5px] font-semibold text-foreground">
                {displayName}
              </span>
              <span className="mt-0.5 flex items-center gap-1.5 text-[11.5px] text-muted-foreground">
                {isLoggedIn && <Sparkles size={11} className="text-[#fcc100]" aria-hidden="true" />}
                <span>{userRole}</span>
              </span>
            </div>
          </div>

          <DropdownMenuSeparator className="my-1.5 bg-border/60" />

          {isLoggedIn ? (
            <div className="flex flex-col gap-0.5">
              <DropdownMenuItem asChild>
                <Link
                  href="/app/ho-so"
                  className="flex items-center gap-3 rounded-[6px] px-3 py-2 text-[13.5px] font-medium text-foreground/90 no-underline"
                >
                  <User size={16} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                  <span>Hồ sơ cá nhân</span>
                </Link>
              </DropdownMenuItem>

              <DropdownMenuItem asChild>
                <Link
                  href="/app/tien-do"
                  className="flex items-center gap-3 rounded-[6px] px-3 py-2 text-[13.5px] font-medium text-foreground/90 no-underline"
                >
                  <Activity size={16} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                  <span>Tiến độ tập luyện</span>
                </Link>
              </DropdownMenuItem>

              <DropdownMenuItem asChild>
                <Link
                  href="/app/thong-bao"
                  className="flex items-center gap-3 rounded-[6px] px-3 py-2 text-[13.5px] font-medium text-foreground/90 no-underline"
                >
                  <Bell size={16} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                  <span>Thông báo</span>
                </Link>
              </DropdownMenuItem>

              <DropdownMenuItem asChild>
                <Link
                  href="/app/cai-dat/thong-bao"
                  className="flex items-center gap-3 rounded-[6px] px-3 py-2 text-[13.5px] font-medium text-foreground/90 no-underline"
                >
                  <Settings size={16} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                  <span>Cài đặt thông báo</span>
                </Link>
              </DropdownMenuItem>

              <DropdownMenuSeparator className="my-1.5 bg-border/60" />

              <DropdownMenuItem
                disabled={loggingOut}
                onSelect={e => {
                  e.preventDefault();
                  void handleLogout();
                }}
                className="flex items-center gap-3 rounded-[6px] px-3 py-2 text-[13.5px] font-medium text-red-600 focus:bg-red-500/10 focus:text-red-700 dark:text-red-400 dark:focus:text-red-300"
              >
                <LogOut size={16} className="shrink-0" aria-hidden="true" />
                <span>{loggingOut ? 'Đang đăng xuất...' : 'Đăng xuất'}</span>
              </DropdownMenuItem>
            </div>
          ) : (
            <div className="flex flex-col gap-1">
              <DropdownMenuItem asChild>
                <Link
                  href="/dang-nhap"
                  className="flex items-center gap-3 rounded-[6px] bg-[#fcc100] px-3 py-2 text-[13.5px] font-semibold text-black no-underline focus:bg-[#ffd429] focus:text-black"
                >
                  <LogIn size={16} className="shrink-0" aria-hidden="true" />
                  <span>Đăng nhập</span>
                </Link>
              </DropdownMenuItem>

              <DropdownMenuItem asChild>
                <Link
                  href="/dang-ky"
                  className="flex items-center gap-3 rounded-[6px] px-3 py-2 text-[13.5px] font-medium text-foreground/90 no-underline"
                >
                  <UserPlus size={16} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                  <span>Đăng ký tài khoản</span>
                </Link>
              </DropdownMenuItem>

              <DropdownMenuSeparator className="my-1.5 bg-border/60" />

              <DropdownMenuItem
                onSelect={() => setSearchOpen(true)}
                className="flex items-center justify-between rounded-[6px] px-3 py-2 text-[13.5px] font-medium text-foreground/90"
              >
                <span className="flex items-center gap-3">
                  <Search size={16} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                  <span>Tìm bài tập</span>
                </span>
                <span className="font-mono text-[11px] text-muted-foreground">⌘K</span>
              </DropdownMenuItem>
            </div>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
