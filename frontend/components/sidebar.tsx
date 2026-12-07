'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Activity,
  Calculator,
  CalendarDays,
  Camera,
  ChevronRight,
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
import { CONTENT_WIDTH } from './layout-width';
import { ThemeToggle } from './theme-toggle';
import { AppleHeaderSearch } from './apple-search';
import { useUiStore } from '../lib/ui-store';
import { cn } from '../lib/utils';
import { AppleAccountCurtain, UserMenu } from './user-menu';
import { NotificationBell } from '../app/notifications/views';

type DropdownLink = {
  href: string;
  label: string;
  description: string;
  icon: LucideIcon;
};

type SecondaryLink = {
  href: string;
  label: string;
};

type NavGroup = {
  id: 'training' | 'explore';
  label: string;
  items: DropdownLink[];
  quickTitle: string;
  quickLinks: SecondaryLink[];
};

const navGroups: NavGroup[] = [
  {
    id: 'training',
    label: 'Tập luyện',
    items: [
      {
        href: '/ke-hoach-tap',
        label: 'Kế hoạch tập',
        description: 'Lộ trình mẫu theo mục tiêu hoặc tự tạo lịch riêng',
        icon: Clock,
      },
      {
        href: '/app/lich',
        label: 'Lịch tập',
        description: 'Sắp xếp buổi tập theo tuần và lịch nhắc',
        icon: CalendarDays,
      },
      {
        href: '/ket-qua-tap',
        label: 'Kết quả tập',
        description: 'Nhật ký buổi tập, mức tạ và phân tích AI',
        icon: FileBarChart2,
      },
    ],
    quickTitle: 'Lối tắt nhanh',
    quickLinks: [
      { href: '/app/tap-ai', label: 'Mở Phòng tập AI' },
      { href: '/app/tien-do', label: 'Xem biểu đồ tiến độ' },
      { href: '/ke-hoach-tap/tu-tao', label: 'Tự tạo kế hoạch mới' },
    ],
  },
  {
    id: 'explore',
    label: 'Khám phá',
    items: [
      {
        href: '/bai-tap',
        label: 'Thư viện bài tập',
        description: 'Kho bài tập chuẩn kỹ thuật kèm minh họa',
        icon: Library,
      },
      {
        href: '/ban-do-co-the',
        label: 'Bản đồ cơ thể 3D',
        description: 'Chạm trực tiếp vào nhóm cơ để chọn bài tập',
        icon: Activity,
      },
      {
        href: '/cong-cu',
        label: 'Công cụ',
        description: 'Tính BMI, TDEE, 1RM và tỷ lệ mỡ cơ thể',
        icon: Calculator,
      },
    ],
    quickTitle: 'Khám phá thêm',
    quickLinks: [
      { href: '/ke-hoach-tap', label: 'Tất cả chương trình mẫu' },
      { href: '/hoi-dap', label: 'Hỏi trợ lý SmartGym' },
    ],
  },
];

export function Sidebar() {
  const pathname = usePathname();
  const { activePanel, setActivePanel, closePanels, searchOpen, setSearchOpen, toggleSearch } = useUiStore();
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const [scrolled, setScrolled] = React.useState(false);
  const [navRunId, setNavRunId] = React.useState(0);
  const [lastGroup, setLastGroup] = React.useState<NavGroup['id']>('training');
  const openGroup: NavGroup['id'] | null =
    activePanel === 'training' || activePanel === 'explore' ? activePanel : null;
  const closeTimerRef = React.useRef<number | null>(null);
  const navRef = React.useRef<HTMLElement | null>(null);
  const headerRef = React.useRef<HTMLElement | null>(null);

  React.useEffect(() => {
    setMobileMenuOpen(false);
    closePanels();
  }, [pathname, closePanels]);

  React.useEffect(() => {
    if (activePanel) {
      setMobileMenuOpen(false);
    }
  }, [activePanel]);

  React.useEffect(() => {
    function onScroll() {
      setScrolled(window.scrollY > 12);
    }
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  React.useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (openGroup && headerRef.current && !headerRef.current.contains(e.target as Node)) {
        closePanels();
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
    document.addEventListener('click', onDocClick, true);
    return () => {
      document.removeEventListener('click', onDocClick, true);
    };
  }, [pathname, openGroup, closePanels]);

  React.useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        toggleSearch();
      } else if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        closePanels();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [toggleSearch, closePanels]);

  function isRouteActive(href: string) {
    if (href === '/app') return pathname === '/app';
    return pathname === href || pathname.startsWith(href + '/');
  }

  function isGroupActive(group: NavGroup) {
    return group.items.some(item => isRouteActive(item.href));
  }

  function cancelCloseTimer() {
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }

  function handleGroupEnter(id: NavGroup['id']) {
    if (activePanel === 'search' || activePanel === 'account') return;
    cancelCloseTimer();
    setLastGroup(id);
    setActivePanel(id);
  }

  function handleGroupClick(id: NavGroup['id']) {
    cancelCloseTimer();
    setMobileMenuOpen(false);
    if (openGroup === id) {
      closePanels();
    } else {
      setLastGroup(id);
      setActivePanel(id);
    }
  }

  function handleGroupLeave() {
    cancelCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      if (useUiStore.getState().activePanel === 'training' || useUiStore.getState().activePanel === 'explore') {
        closePanels();
      }
    }, 180);
  }

  const activeNavGroup = navGroups.find(g => g.id === (openGroup ?? lastGroup)) ?? navGroups[0];
  const isNavCurtainOpen = Boolean(openGroup);

  const isOverviewActive = isRouteActive('/app');
  const isChatActive = isRouteActive('/hoi-dap');
  const isPoseActive = isRouteActive('/app/tap-ai');

  return (
    <>
      {/* Top edge route-transition progress bar */}
      {navRunId > 0 && (
        <div
          key={navRunId}
          aria-hidden="true"
          className="pointer-events-none fixed top-0 right-0 left-0 z-[60] h-[2px] origin-left bg-primary"
          style={{
            animation: 'bc-nav-sweep 0.95s cubic-bezier(0.16, 1, 0.3, 1) forwards',
          }}
        />
      )}

      {/* Subtle backdrop dim when Craft.do morphing pill dropdown is open */}
      <div
        aria-hidden="true"
        onClick={closePanels}
        className={cn(
          'fixed inset-0 z-40 hidden bg-black/15 backdrop-blur-[2px] transition-opacity duration-300 lg:block dark:bg-black/40',
          isNavCurtainOpen ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0',
        )}
      />

      <header
        ref={headerRef}
        className="pointer-events-none fixed top-0 right-0 left-0 z-50 w-full text-foreground"
      >
        {/* Full-Width Hairline Frosted-Glass Bar (always visible) */}
        <div
          onMouseEnter={() => {
            if (isNavCurtainOpen) cancelCloseTimer();
          }}
          onMouseLeave={() => {
            if (isNavCurtainOpen) handleGroupLeave();
          }}
          className={cn(
            'pointer-events-auto relative mx-auto w-full border-b border-border/70 bg-card/82 backdrop-blur-xl transition-shadow duration-300 dark:border-white/[0.08] dark:bg-[#141416]/85',
            (scrolled || isNavCurtainOpen) &&
              'shadow-[0_4px_20px_-6px_rgba(0,0,0,0.08)] dark:shadow-[0_6px_24px_-6px_rgba(0,0,0,0.5)]',
          )}
        >
          {/* Main Bar — 3-column grid on desktop so center nav is dead-center */}
          <div className={cn(CONTENT_WIDTH, 'flex h-[52px] items-center justify-between gap-2 lg:grid lg:grid-cols-[1fr_auto_1fr]')}>
            {/* Brand */}
            <Link
              href="/"
              aria-label="SmartGym Trang chủ"
              className="inline-flex min-w-0 items-center gap-2 justify-self-start text-foreground no-underline transition-opacity duration-200 hover:opacity-80"
            >
              <span className="truncate font-display text-[15px] font-bold tracking-tight sm:text-base">
                SmartGym
              </span>
            </Link>

            {/* Center Navigation — dead-center via grid */}
            <nav
              ref={navRef}
              aria-label="Điều hướng chính"
              className="hidden h-full items-center gap-6 justify-self-center lg:flex"
            >
              <Link
                href="/app"
                aria-current={isOverviewActive ? 'page' : undefined}
                onMouseEnter={() => {
                  if (isNavCurtainOpen) closePanels();
                }}
                className={cn(
                  'inline-flex h-full items-center whitespace-nowrap text-[14px] tracking-[-0.015em] no-underline transition-all duration-200',
                  isNavCurtainOpen
                    ? 'text-foreground/35 hover:text-foreground'
                    : isOverviewActive
                      ? 'font-semibold text-foreground'
                      : 'font-normal text-foreground/75 hover:text-foreground',
                )}
              >
                Tổng quan
              </Link>

              {navGroups.map(group => {
                const active = isGroupActive(group);
                const isOpen = openGroup === group.id;
                const dimmed = isNavCurtainOpen && !isOpen;
                return (
                  <button
                    key={group.id}
                    type="button"
                    aria-expanded={isOpen}
                    aria-haspopup="menu"
                    onMouseEnter={() => handleGroupEnter(group.id)}
                    onClick={() => handleGroupClick(group.id)}
                    className={cn(
                      'inline-flex h-full cursor-pointer items-center whitespace-nowrap text-[14px] tracking-[-0.015em] transition-all duration-200',
                      dimmed
                        ? 'font-normal text-foreground/35 hover:text-foreground'
                        : isOpen || active
                          ? 'font-semibold text-foreground'
                          : 'font-normal text-foreground/75 hover:text-foreground',
                    )}
                  >
                    {group.label}
                  </button>
                );
              })}

              <Link
                href="/hoi-dap"
                aria-current={isChatActive ? 'page' : undefined}
                onMouseEnter={() => {
                  if (isNavCurtainOpen) closePanels();
                }}
                className={cn(
                  'inline-flex h-full items-center whitespace-nowrap text-[14px] tracking-[-0.015em] no-underline transition-all duration-200',
                  isNavCurtainOpen
                    ? 'text-foreground/35 hover:text-foreground'
                    : isChatActive
                      ? 'font-semibold text-foreground'
                      : 'font-normal text-foreground/75 hover:text-foreground',
                )}
              >
                Hỏi đáp
              </Link>
            </nav>

            {/* Right Controls + CTA Pill */}
            <div className="flex items-center gap-0.5 justify-self-end sm:gap-1">
              <button
                type="button"
                onClick={() => {
                  cancelCloseTimer();
                  setMobileMenuOpen(false);
                  toggleSearch();
                }}
                aria-label="Tìm kiếm nhanh (Ctrl+K)"
                aria-expanded={searchOpen}
                title="Tìm kiếm nhanh (Ctrl+K)"
                className={cn(
                  'inline-flex size-8 cursor-pointer items-center justify-center rounded-full transition-colors',
                  searchOpen
                    ? 'bg-foreground/10 text-foreground'
                    : 'text-foreground/65 hover:bg-foreground/[0.06] hover:text-foreground',
                )}
              >
                {searchOpen ? <X size={16} aria-hidden="true" /> : <Search size={16} aria-hidden="true" />}
              </button>

              <ThemeToggle className="size-8 rounded-full border-transparent bg-transparent text-foreground/65 hover:border-transparent hover:bg-foreground/[0.06] hover:text-foreground" />

              <NotificationBell />

              <UserMenu align="bottom" />

              <Link
                href="/app/tap-ai"
                aria-current={isPoseActive ? 'page' : undefined}
                className={cn(
                  'ml-1.5 hidden h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold no-underline shadow-sm transition-all duration-200 sm:inline-flex',
                  isPoseActive
                    ? 'border border-primary/60 bg-primary/15 text-primary-ink'
                    : 'bg-primary text-primary-foreground hover:bg-primary/85',
                )}
              >
                <Camera size={14} aria-hidden="true" />
                <span>Phòng tập AI</span>
              </Link>

              <button
                type="button"
                onClick={() => {
                  closePanels();
                  setMobileMenuOpen(v => !v);
                }}
                aria-label={mobileMenuOpen ? 'Đóng menu' : 'Mở thanh chức năng'}
                aria-expanded={mobileMenuOpen}
                className="inline-flex size-9 cursor-pointer items-center justify-center rounded-full text-foreground hover:bg-foreground/[0.06] lg:hidden"
              >
                {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
              </button>
            </div>
          </div>

          {/* Compact Craft.do Morphing Expanding Dropdown INSIDE the same Floating Glass Pill */}
          <div
            role="menu"
            aria-label={activeNavGroup.label}
            aria-hidden={!isNavCurtainOpen}
            className={cn(
              'hidden transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] lg:grid',
              isNavCurtainOpen
                ? 'pointer-events-auto grid-rows-[1fr] opacity-100'
                : 'pointer-events-none grid-rows-[0fr] opacity-0',
            )}
          >
            <div className="overflow-hidden">
              <div className="border-t border-black/[0.06] dark:border-white/[0.08]" />
              <div className={cn(CONTENT_WIDTH, 'grid grid-cols-[1.6fr_1fr] items-center gap-4 py-3')}>
                {/* Compact horizontal glass sub-cards (icon + title, zero fluff) */}
                <div className="grid grid-cols-3 gap-2">
                  {activeNavGroup.items.map(item => {
                    const itemActive = isRouteActive(item.href);
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        role="menuitem"
                        tabIndex={isNavCurtainOpen ? 0 : -1}
                        aria-current={itemActive ? 'page' : undefined}
                        onClick={closePanels}
                        className={cn(
                          'group flex items-center gap-2.5 rounded-xl px-3 py-2.5 no-underline transition-all duration-200 ease-out hover:scale-[1.02]',
                          itemActive
                            ? 'bg-primary/15 ring-1 ring-primary/40'
                            : 'bg-black/[0.03] hover:bg-black/[0.06] dark:bg-white/[0.04] dark:hover:bg-white/[0.08]',
                        )}
                      >
                        <span
                          className={cn(
                            'inline-flex size-7 shrink-0 items-center justify-center rounded-lg transition-colors',
                            itemActive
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

                {/* Compact quick links column */}
                <div className="flex flex-col border-l border-black/[0.06] pl-4 dark:border-white/[0.08]">
                  <ul className="space-y-0.5">
                    {activeNavGroup.quickLinks.map(ql => (
                      <li key={ql.href}>
                        <Link
                          href={ql.href}
                          role="menuitem"
                          tabIndex={isNavCurtainOpen ? 0 : -1}
                          onClick={closePanels}
                          className="group flex items-center justify-between rounded-lg px-2 py-1.5 text-[12px] font-medium text-foreground/75 no-underline transition-colors hover:bg-black/[0.04] hover:text-foreground dark:hover:bg-white/[0.06]"
                        >
                          <span className="truncate">{ql.label}</span>
                          <ChevronRight
                            size={13}
                            aria-hidden="true"
                            className="shrink-0 text-muted-foreground/60 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-foreground"
                          />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>

          {/* Mobile Menu INSIDE the same floating pill */}
          {mobileMenuOpen && (
            <nav
              aria-label="Menu di động"
              className="max-h-[calc(100dvh-5.5rem)] overflow-y-auto border-t border-black/[0.06] px-4 py-3.5 lg:hidden dark:border-white/[0.08]"
            >
              <div className="flex flex-col gap-2.5">
                <Link
                  href="/app/tap-ai"
                  className="flex items-center justify-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground no-underline hover:bg-primary/85 sm:hidden"
                >
                  <Camera size={16} aria-hidden="true" />
                  <span>Phòng tập AI</span>
                </Link>

                <Link
                  href="/app"
                  className={cn(
                    'flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium no-underline transition-colors',
                    isOverviewActive
                      ? 'bg-primary/15 font-semibold text-foreground'
                      : 'text-foreground/80 hover:bg-black/[0.04] dark:hover:bg-white/[0.06]',
                  )}
                >
                  <Home size={16} aria-hidden="true" />
                  <span>Tổng quan</span>
                </Link>

                {navGroups.map(group => (
                  <div key={group.id} className="space-y-1 border-t border-black/[0.06] pt-2.5 dark:border-white/[0.08]">
                    <p className="px-3 text-[11px] font-semibold text-muted-foreground">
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
                            'flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium no-underline transition-colors',
                            active
                              ? 'bg-primary/15 font-semibold text-foreground'
                              : 'text-foreground/75 hover:bg-black/[0.04] hover:text-foreground dark:hover:bg-white/[0.06]',
                          )}
                        >
                          <Icon size={16} aria-hidden="true" />
                          <span>{item.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                ))}

                <div className="border-t border-black/[0.06] pt-2.5 dark:border-white/[0.08]">
                  <Link
                    href="/hoi-dap"
                    className={cn(
                      'flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium no-underline transition-colors',
                      isChatActive
                        ? 'bg-primary/15 font-semibold text-foreground'
                        : 'text-foreground/80 hover:bg-black/[0.04] dark:hover:bg-white/[0.06]',
                    )}
                  >
                    <MessageSquare size={16} aria-hidden="true" />
                    <span>Hỏi đáp</span>
                  </Link>
                </div>
              </div>
            </nav>
          )}
        </div>

        {/* Keep Search & Account Curtains interactive */}
        <div className="pointer-events-auto">
          <AppleHeaderSearch open={searchOpen} onOpenChange={setSearchOpen} />
          <AppleAccountCurtain />
        </div>
      </header>
    </>
  );
}
