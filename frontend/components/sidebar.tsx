'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Activity,
  Calculator,
  CalendarDays,
  Camera,
  ChevronDown,
  Clock,
  FileBarChart2,
  Home,
  Library,
  Menu,
  MessageSquare,
  Search,
  X,
  type LucideIcon,
} from 'lucide-react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { ThemeToggle } from './theme-toggle';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';
import { useUiStore } from '../lib/ui-store';
import { cn } from '../lib/utils';
import { UserMenu } from './user-menu';

type DropdownLink = {
  href: string;
  label: string;
  description: string;
  icon: LucideIcon;
};

type NavGroup = {
  id: 'training' | 'explore';
  label: string;
  items: DropdownLink[];
};

const navGroups: NavGroup[] = [
  {
    id: 'training',
    label: 'Tập luyện',
    items: [
      {
        href: '/app/tap-ai',
        label: 'Phòng tập AI',
        description: 'Tập luyện với camera AI Pose theo thời gian thực',
        icon: Camera,
      },
      {
        href: '/ke-hoach-tap',
        label: 'Kế hoạch tập',
        description: 'Giáo án & lịch trình chuẩn hóa theo mục tiêu',
        icon: Clock,
      },
      {
        href: '/ket-qua-tap',
        label: 'Kết quả tập',
        description: 'Lịch sử buổi tập AI & điểm kỹ thuật',
        icon: FileBarChart2,
      },
      {
        href: '/app/lich',
        label: 'Lịch & Chương trình',
        description: 'Quản lý lịch tập cá nhân hàng tuần',
        icon: CalendarDays,
      },
    ],
  },
  {
    id: 'explore',
    label: 'Khám phá',
    items: [
      {
        href: '/bai-tap',
        label: 'Thư viện bài tập',
        description: 'Danh mục bài tập, kỹ thuật & nhóm cơ',
        icon: Library,
      },
      {
        href: '/ban-do-co-the',
        label: 'Bản đồ cơ thể 3D',
        description: 'Chọn nhóm cơ trực quan trên mô hình',
        icon: Activity,
      },
      {
        href: '/cong-cu',
        label: 'Công cụ (BMI/TDEE)',
        description: 'Tính chỉ số cơ thể, calo & macro',
        icon: Calculator,
      },
    ],
  },
];

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { searchOpen, setSearchOpen, toggleSearch } = useUiStore();
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const [quickQuery, setQuickQuery] = React.useState('');
  const [scrolled, setScrolled] = React.useState(false);
  const [navRunId, setNavRunId] = React.useState(0);
  const [openGroup, setOpenGroup] = React.useState<NavGroup['id'] | null>(null);
  const closeTimerRef = React.useRef<number | null>(null);
  const navRef = React.useRef<HTMLElement | null>(null);

  React.useEffect(() => {
    setMobileMenuOpen(false);
    setOpenGroup(null);
  }, [pathname]);

  React.useEffect(() => {
    function onScroll() {
      setScrolled(window.scrollY > 8);
    }
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  React.useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (openGroup && navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenGroup(null);
      }

      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
        return;
      }
      const target = (e.target as HTMLElement | null)?.closest('a');
      if (!target) return;
      const href = target.getAttribute('href');
      if (
        !href ||
        href.startsWith('#') ||
        href.startsWith('http') ||
        href.startsWith('mailto:') ||
        target.target === '_blank' ||
        target.hasAttribute('download')
      ) {
        return;
      }
      const nextPath = href.split('?')[0].split('#')[0];
      if (nextPath && nextPath !== pathname) {
        setNavRunId(id => id + 1);
      }
    }
    // Use capture phase because next/link calls e.preventDefault() during bubble
    document.addEventListener('click', onDocClick, true);
    return () => {
      document.removeEventListener('click', onDocClick, true);
    };
  }, [pathname, openGroup]);

  React.useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        toggleSearch();
      } else if (e.key === 'Escape') {
        setOpenGroup(null);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [toggleSearch]);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSearchOpen(false);
    const q = quickQuery.trim().slice(0, 100);
    router.push(q ? '/bai-tap?q=' + encodeURIComponent(q) : '/bai-tap');
  }

  function isRouteActive(href: string) {
    if (href === '/app') return pathname === '/app';
    return pathname === href || pathname.startsWith(href + '/');
  }

  function isGroupActive(group: NavGroup) {
    return group.items.some(item => isRouteActive(item.href));
  }

  function handleGroupEnter(id: NavGroup['id']) {
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setOpenGroup(id);
  }

  function handleGroupLeave() {
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = window.setTimeout(() => {
      setOpenGroup(null);
    }, 120);
  }

  const isOverviewActive = isRouteActive('/app');
  const isChatActive = isRouteActive('/hoi-dap');
  const isPoseActive = isRouteActive('/app/tap-ai');

  return (
    <>
      {/* Hộp thoại Tìm kiếm nhanh toàn cục (⌘K) */}
      <Dialog open={searchOpen} onOpenChange={setSearchOpen}>
        <DialogContent className="top-[14%] w-[calc(100vw-2rem)] translate-y-0 rounded-[10px] sm:top-[18%] sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="font-display uppercase tracking-wide">
              Tìm kiếm trên SmartGym
            </DialogTitle>
            <DialogDescription>
              Nhập tên bài tập, nhóm cơ hoặc dụng cụ tập luyện.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onSubmit} className="mt-2 flex flex-col gap-3">
            <div className="relative flex items-center">
              <Search
                className="pointer-events-none absolute left-3.5 h-4 w-4 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                name="q"
                value={quickQuery}
                onChange={e => setQuickQuery(e.target.value)}
                placeholder="Tìm bài tập (ví dụ: Squat, Chống đẩy, Plank)..."
                maxLength={100}
                autoFocus
                className="pl-10 text-base"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                <span>Gợi ý:</span>
                {['Squat', 'Chống đẩy', 'Plank', 'Deadlift'].map(term => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => {
                      setSearchOpen(false);
                      router.push('/bai-tap?q=' + encodeURIComponent(term));
                    }}
                    className="cursor-pointer rounded-[4px] border border-border bg-muted px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:border-[#fcc100] hover:text-[#856000] dark:hover:text-[#fcc100]"
                  >
                    {term}
                  </button>
                ))}
              </div>
              <Button type="submit" size="sm" className="uppercase">
                Tìm kiếm
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Boostcamp-Inspired Sticky Top Header (72px, Obsidian/Light adaptive + Gold #FCC100 CTA) */}
      <header
        className={cn(
          'sticky top-0 z-50 w-full border-b transition-[background-color,border-color,box-shadow] duration-300 backdrop-blur-md',
          scrolled
            ? 'border-border bg-background/95 shadow-[0_8px_24px_-12px_rgba(0,0,0,0.28)] dark:border-white/[0.1] dark:bg-black/95 dark:shadow-[0_10px_30px_-10px_rgba(0,0,0,0.75)]'
            : 'border-border/60 bg-background/90 dark:border-white/[0.06] dark:bg-black/90',
          'text-foreground dark:text-white',
        )}
      >
        {/* Top edge route-transition progress bar (#fcc100 Boostcamp Gold) */}
        {navRunId > 0 && (
          <div
            key={navRunId}
            aria-hidden="true"
            className="pointer-events-none absolute top-0 right-0 left-0 z-[60] h-[3px] origin-left bg-[#fcc100] shadow-[0_0_12px_rgba(252,193,0,0.85)]"
            style={{
              animation: 'bc-nav-sweep 0.95s cubic-bezier(0.16, 1, 0.3, 1) forwards',
            }}
          />
        )}

        <div className="flex h-[72px] w-full items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6 lg:px-10">
          {/* Brand */}
          <Link
            href="/"
            aria-label="SmartGym Trang chủ"
            className="inline-flex min-w-0 items-center gap-2.5 text-foreground no-underline dark:text-white"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] bg-[#fcc100] font-display text-xs font-black tracking-tighter text-black">
              SG
            </span>
            <span className="truncate font-display text-base font-extrabold tracking-[0.08em] uppercase">
              SMARTGYM
            </span>
          </Link>

          {/* Desktop Navigation: Boostcamp-style clean grouped dropdowns */}
          <nav
            ref={navRef}
            aria-label="Điều hướng chính"
            className="hidden h-full items-center gap-2 lg:flex xl:gap-4"
          >
            <Link
              href="/app"
              aria-current={isOverviewActive ? 'page' : undefined}
              className={cn(
                'relative inline-flex h-full items-center whitespace-nowrap px-3 text-[15px] font-semibold no-underline transition-colors duration-200',
                isOverviewActive
                  ? 'text-[#856000] dark:text-[#fcc100]'
                  : 'text-muted-foreground hover:text-foreground dark:text-zinc-200 dark:hover:text-[#fcc100]',
              )}
            >
              Tổng quan
            </Link>

            {navGroups.map(group => {
              const active = isGroupActive(group);
              const isOpen = openGroup === group.id;
              return (
                <div
                  key={group.id}
                  className="relative flex h-full items-center"
                  onMouseEnter={() => handleGroupEnter(group.id)}
                  onMouseLeave={handleGroupLeave}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-haspopup="menu"
                    onClick={() => setOpenGroup(isOpen ? null : group.id)}
                    className={cn(
                      'inline-flex h-full cursor-pointer items-center gap-1.5 whitespace-nowrap px-3 text-[15px] font-semibold transition-colors duration-200',
                      active || isOpen
                        ? 'text-[#856000] dark:text-[#fcc100]'
                        : 'text-muted-foreground hover:text-foreground dark:text-zinc-200 dark:hover:text-[#fcc100]',
                    )}
                  >
                    <span>{group.label}</span>
                    <ChevronDown
                      size={14}
                      aria-hidden="true"
                      className={cn(
                        'transition-transform duration-200 ease-out',
                        isOpen && 'rotate-180',
                      )}
                    />
                  </button>

                  {isOpen && (
                    <div
                      role="menu"
                      aria-label={group.label}
                      className="absolute left-0 top-[calc(100%-4px)] z-50 w-[310px] rounded-[10px] border border-border bg-popover/98 p-2 text-popover-foreground shadow-2xl backdrop-blur-xl dark:border-white/[0.1] dark:bg-[#141413]/98 animate-in fade-in slide-in-from-top-1 duration-150"
                    >
                      <div className="flex flex-col gap-0.5">
                        {group.items.map(item => {
                          const ItemIcon = item.icon;
                          const itemActive = isRouteActive(item.href);
                          return (
                            <Link
                              key={item.href}
                              href={item.href}
                              role="menuitem"
                              onClick={() => setOpenGroup(null)}
                              className={cn(
                                'flex items-start gap-3 rounded-[6px] px-3 py-2.5 no-underline transition-colors duration-150',
                                itemActive
                                  ? 'bg-[#fcc100]/15 text-foreground dark:bg-[#fcc100]/15'
                                  : 'text-foreground hover:bg-muted/80 dark:hover:bg-white/[0.06]',
                              )}
                            >
                              <span
                                className={cn(
                                  'mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] transition-colors',
                                  itemActive
                                    ? 'bg-[#fcc100] text-black'
                                    : 'bg-muted text-muted-foreground dark:bg-white/[0.08] dark:text-zinc-300',
                                )}
                              >
                                <ItemIcon size={15} aria-hidden="true" />
                              </span>
                              <span className="min-w-0">
                                <span
                                  className={cn(
                                    'block text-[13.5px] font-semibold leading-snug',
                                    itemActive && 'text-[#856000] dark:text-[#fcc100]',
                                  )}
                                >
                                  {item.label}
                                </span>
                                <span className="mt-0.5 block text-[11.5px] leading-snug text-muted-foreground">
                                  {item.description}
                                </span>
                              </span>
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            <Link
              href="/hoi-dap"
              aria-current={isChatActive ? 'page' : undefined}
              className={cn(
                'relative inline-flex h-full items-center whitespace-nowrap px-3 text-[15px] font-semibold no-underline transition-colors duration-200',
                isChatActive
                  ? 'text-[#856000] dark:text-[#fcc100]'
                  : 'text-muted-foreground hover:text-foreground dark:text-zinc-200 dark:hover:text-[#fcc100]',
              )}
            >
              Trợ lý AI
            </Link>
          </nav>

          {/* Right Controls + Boostcamp Signature Gold CTA */}
          <div className="flex items-center gap-1 sm:gap-2">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Tìm kiếm nhanh (Ctrl+K)"
              title="Tìm kiếm nhanh (Ctrl+K)"
              className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-[4px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground dark:text-zinc-300 dark:hover:bg-[#1f1f1f] dark:hover:text-white"
            >
              <Search size={17} aria-hidden="true" />
            </button>

            <ThemeToggle className="h-10 w-10 rounded-[4px] border-transparent bg-transparent text-muted-foreground hover:border-transparent hover:bg-muted hover:text-foreground dark:text-zinc-300 dark:hover:bg-[#1f1f1f] dark:hover:text-white" />

            <UserMenu align="bottom" />

            <Link
              href="/app/tap-ai"
              aria-current={isPoseActive ? 'page' : undefined}
              className={cn(
                'bc-cta-sheen ml-1 hidden h-10 items-center gap-2 rounded-[4px] bg-[#fcc100] px-5 text-[14px] font-semibold text-black no-underline transition-colors hover:bg-[#ffd429] sm:inline-flex',
                isPoseActive && 'bg-[#ffd429]',
              )}
            >
              <Camera size={15} aria-hidden="true" />
              <span>Phòng tập AI</span>
            </Link>

            <button
              type="button"
              onClick={() => setMobileMenuOpen(v => !v)}
              aria-label={mobileMenuOpen ? 'Đóng menu' : 'Mở thanh chức năng'}
              aria-expanded={mobileMenuOpen}
              className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-[4px] text-foreground hover:bg-muted lg:hidden"
            >
              {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Drawer */}
        {mobileMenuOpen && (
          <nav
            aria-label="Menu di động"
            className="max-h-[calc(100dvh-72px)] overflow-y-auto border-t border-border bg-background px-4 py-4 lg:hidden dark:border-white/10 dark:bg-[#0b0b0a]"
          >
            <div className="flex flex-col gap-3">
              <Link
                href="/app/tap-ai"
                className="flex items-center justify-center gap-2 rounded-[4px] bg-[#fcc100] px-4 py-3 text-sm font-semibold text-black no-underline hover:bg-[#ffd429] sm:hidden"
              >
                <Camera size={16} aria-hidden="true" />
                <span>Phòng tập AI</span>
              </Link>

              <Link
                href="/app"
                className={cn(
                  'flex items-center gap-3 rounded-[4px] px-3 py-2.5 text-sm font-semibold no-underline transition-colors',
                  isOverviewActive
                    ? 'bg-muted text-[#856000] dark:bg-[#1f1f1f] dark:text-[#fcc100]'
                    : 'text-foreground hover:bg-muted/60',
                )}
              >
                <Home size={17} aria-hidden="true" />
                <span>Tổng quan</span>
              </Link>

              {navGroups.map(group => (
                <div key={group.id} className="space-y-1 border-t border-border/60 pt-2.5 dark:border-white/[0.08]">
                  <p className="px-3 font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                    {group.label}
                  </p>
                  {group.items.map(item => {
                    const active = isRouteActive(item.href);
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        className={cn(
                          'flex items-center gap-3 rounded-[4px] px-3 py-2 text-sm font-semibold no-underline transition-colors',
                          active
                            ? 'bg-muted text-[#856000] dark:bg-[#1f1f1f] dark:text-[#fcc100]'
                            : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                        )}
                      >
                        <Icon size={16} aria-hidden="true" />
                        <span>{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              ))}

              <div className="border-t border-border/60 pt-2.5 dark:border-white/[0.08]">
                <Link
                  href="/hoi-dap"
                  className={cn(
                    'flex items-center gap-3 rounded-[4px] px-3 py-2.5 text-sm font-semibold no-underline transition-colors',
                    isChatActive
                      ? 'bg-muted text-[#856000] dark:bg-[#1f1f1f] dark:text-[#fcc100]'
                      : 'text-foreground hover:bg-muted/60',
                  )}
                >
                  <MessageSquare size={17} aria-hidden="true" />
                  <span>Trợ lý AI</span>
                </Link>
              </div>
            </div>
          </nav>
        )}
      </header>
    </>
  );
}
