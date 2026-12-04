'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ArrowLeft,
  CalendarRange,
  Camera,
  ChevronDown,
  Dumbbell,
  LayoutGrid,
  LogOut,
  Menu,
  PanelLeftClose,
  ShieldCheck,
  X,
} from 'lucide-react';
import { ThemeToggle } from '../../components/theme-toggle';
import { LogoutButton } from '../auth/forms';
import { cn } from '../../lib/utils';

type NavLink = { href: string; label: string; icon: React.ComponentType<{ className?: string }> };
type NavGroup = { id: string; label: string; icon: React.ComponentType<{ className?: string }>; children: { href: string; label: string }[] };
type NavEntry = NavLink | NavGroup;

/** Sidebar: one link for the overview, then one dropdown per area of work. */
const navigation: NavEntry[] = [
  { href: '/admin', label: 'Tổng quan', icon: LayoutGrid },
  {
    id: 'exercises',
    label: 'Bài tập',
    icon: Dumbbell,
    children: [
      { href: '/admin/bai-tap', label: 'Kho bài tập' },
      { href: '/admin/bai-tap/moi', label: 'Thêm bài tập' },
      { href: '/admin/noi-dung/muscle-group', label: 'Nhóm cơ' },
      { href: '/admin/noi-dung/equipment', label: 'Dụng cụ' },
      { href: '/admin/noi-dung/media', label: 'Media' },
    ],
  },
  {
    id: 'programs',
    label: 'Chương trình',
    icon: CalendarRange,
    children: [
      { href: '/admin/lo-trinh-mau', label: 'Danh sách chương trình' },
      { href: '/admin/chuong-trinh/danh-muc', label: 'Danh mục (Mục)' },
    ],
  },
  {
    id: 'ai',
    label: 'AI',
    icon: Camera,
    children: [
      { href: '/admin/phong-tap', label: 'Phòng tập AI' },
      { href: '/admin/tri-thuc', label: 'Kho tri thức AI' },
    ],
  },
  {
    id: 'system',
    label: 'Hệ thống',
    icon: ShieldCheck,
    children: [
      { href: '/admin/nguoi-dung', label: 'Người dùng' },
      { href: '/admin/nhap-xuat', label: 'Nhập và xuất nội dung' },
      { href: '/admin/nhat-ky', label: 'Nhật ký thay đổi' },
    ],
  },
];

const isGroup = (entry: NavEntry): entry is NavGroup => 'children' in entry;

/** `/admin/bai-tap` also covers an exercise's own pages, but not the "add" page. */
function isActive(pathname: string, href: string) {
  if (href === '/admin') return pathname === href;
  if (href === '/admin/bai-tap') return pathname === href || (pathname.startsWith(href + '/') && !pathname.startsWith('/admin/bai-tap/moi'));
  return pathname === href || pathname.startsWith(href + '/');
}

const COLLAPSED_STORAGE_KEY = 'smartgym.cms.sidebarCollapsed';

function getBreadcrumb(pathname: string) {
  if (pathname === '/admin') return 'Tổng quan';
  if (pathname.startsWith('/admin/noi-dung/muscle-group')) return 'Bài tập / Nhóm cơ';
  if (pathname.startsWith('/admin/noi-dung/equipment')) return 'Bài tập / Dụng cụ';
  if (pathname.startsWith('/admin/noi-dung/media')) return 'Bài tập / Media';
  if (pathname === '/admin/bai-tap/moi') return 'Bài tập / Thêm bài tập';
  if (pathname.startsWith('/admin/bai-tap')) return 'Bài tập / Kho bài tập';
  if (pathname.startsWith('/admin/chuong-trinh/danh-muc')) return 'Chương trình / Danh mục';
  if (pathname.startsWith('/admin/lo-trinh-mau')) return 'Chương trình / Danh sách chương trình';
  if (pathname.startsWith('/admin/phong-tap')) return 'AI / Phòng tập AI';
  if (pathname.startsWith('/admin/nguoi-dung')) return 'Hệ thống / Người dùng';
  if (pathname.startsWith('/admin/tri-thuc')) return 'AI / Kho tri thức AI';
  if (pathname.startsWith('/admin/nhap-xuat')) return 'Hệ thống / Nhập và xuất';
  if (pathname.startsWith('/admin/nhat-ky')) return 'Hệ thống / Nhật ký thay đổi';
  return 'Quản trị nội dung';
}

export function AdminShell({
  displayName,
  email,
  children,
}: {
  displayName?: string;
  email?: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [collapsed, setCollapsed] = React.useState(false);
  // Groups the user opened or closed by hand; the group of the current page is open unless closed.
  const [toggled, setToggled] = React.useState<Record<string, boolean>>({});
  const groupOpen = (group: NavGroup) =>
    toggled[group.id] ?? group.children.some(c => isActive(pathname, c.href));
  const menuButton = React.useRef<HTMLButtonElement>(null);

  React.useEffect(() => {
    try {
      const saved = localStorage.getItem(COLLAPSED_STORAGE_KEY);
      if (saved !== null) setCollapsed(saved === 'true');
    } catch {}
  }, []);

  const toggleCollapse = React.useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(COLLAPSED_STORAGE_KEY, String(next));
      } catch {}
      return next;
    });
  }, []);

  React.useEffect(() => {
    function handleKeyDown(e: globalThis.KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        const target = e.target as HTMLElement | null;
        if (
          target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.isContentEditable)
        ) {
          return;
        }
        e.preventDefault();
        toggleCollapse();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [toggleCollapse]);

  React.useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  function closeMenu() {
    setMobileOpen(false);
    menuButton.current?.focus();
  }

  const breadcrumb = getBreadcrumb(pathname);

  return (
    <div className="cms-shell flex min-h-screen w-full bg-background text-foreground transition-colors duration-150 selection:bg-primary/25">
      {mobileOpen && (
        <button
          type="button"
          aria-label="Đóng menu"
          onClick={closeMenu}
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-xs lg:hidden"
        />
      )}

      {/* LINEAR SIDEBAR (Hỗ trợ cả Sáng & Tối) */}
      <aside
        id="cms-sidebar"
        onKeyDown={(event) => {
          if (event.key === 'Escape' && mobileOpen) closeMenu();
        }}
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex flex-col justify-between overflow-y-auto border-r border-border bg-sidebar p-3 transition-[width] duration-200 ease-in-out lg:sticky lg:top-0 lg:z-auto lg:h-screen lg:shrink-0',
          collapsed ? 'lg:w-[68px]' : 'lg:w-60',
          mobileOpen ? 'block w-60' : 'hidden lg:flex',
        )}
      >
        <div>
          {/* Header của Sidebar */}
          <div
            className={cn(
              'mb-6 flex min-h-9 items-center gap-2 border-b border-border/60 pb-3',
              collapsed ? 'justify-center px-0' : 'justify-between px-1',
            )}
          >
            {collapsed ? (
              <button
                type="button"
                onClick={toggleCollapse}
                title="Mở rộng thanh bên (Ctrl+B)"
                aria-label="Mở rộng thanh bên"
                className="grid size-9 place-items-center rounded-lg bg-primary text-primary-foreground shadow-[0_0_15px_rgba(99,102,241,0.35)] hover:opacity-90 transition-all cursor-pointer"
              >
                <Dumbbell className="size-4.5" />
              </button>
            ) : (
              <>
                <Link
                  href="/admin"
                  className="flex items-center gap-2.5 font-bold tracking-tight text-sm text-foreground no-underline"
                >
                  <span className="grid size-7.5 place-items-center rounded-lg bg-primary text-primary-foreground shadow-[0_0_15px_rgba(99,102,241,0.35)]">
                    <Dumbbell className="size-4" />
                  </span>
                  <span className="truncate">SmartGym</span>
                  <span className="rounded border border-border bg-card px-1.5 py-0.5 font-mono text-[9px] font-semibold text-primary">
                    CMS
                  </span>
                </Link>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={toggleCollapse}
                    aria-label="Thu gọn thanh bên"
                    title="Thu gọn thanh bên (Ctrl+B)"
                    className="hidden lg:flex items-center justify-center rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground transition-colors cursor-pointer"
                  >
                    <PanelLeftClose className="size-4" />
                  </button>

                  <button
                    type="button"
                    onClick={closeMenu}
                    aria-label="Đóng điều hướng"
                    className="rounded p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground lg:hidden"
                  >
                    <X className="size-5" />
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Danh mục điều hướng */}
          <nav aria-label="Điều hướng CMS" className="space-y-1">
            {navigation.map(entry => {
              if (!isGroup(entry)) {
                const { href, label, icon: Icon } = entry;
                const active = isActive(pathname, href);
                return (
                  <Link
                    key={href}
                    href={href}
                    title={collapsed ? label : undefined}
                    aria-label={label}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'flex items-center gap-2.5 rounded-lg text-xs font-medium transition-all duration-150',
                      collapsed ? 'mx-auto h-9 w-9 justify-center p-0' : 'px-2.5 py-2',
                      active
                        ? 'border border-primary/30 bg-primary/15 font-semibold text-primary shadow-xs'
                        : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                    )}
                  >
                    <Icon className="size-4 shrink-0" />
                    {!collapsed && <span className="truncate">{label}</span>}
                  </Link>
                );
              }
              const { id, label, icon: Icon, children } = entry;
              const groupActive = children.some(c => isActive(pathname, c.href));
              if (collapsed) {
                const target = children.find(c => isActive(pathname, c.href)) ?? children[0];
                return (
                  <Link
                    key={id}
                    href={target.href}
                    title={label + ' — ' + children.map(c => c.label).join(', ')}
                    aria-label={label}
                    className={cn(
                      'mx-auto flex h-9 w-9 items-center justify-center rounded-lg transition-all duration-150',
                      groupActive ? 'border border-primary/30 bg-primary/15 text-primary' : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                    )}
                  >
                    <Icon className="size-4 shrink-0" />
                  </Link>
                );
              }
              const open = groupOpen(entry);
              return (
                <div key={id} className="space-y-1">
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-controls={'cms-nav-' + id}
                    onClick={() => setToggled(t => ({ ...t, [id]: !open }))}
                    className={cn(
                      'flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-medium transition-all duration-150',
                      groupActive ? 'bg-primary/10 font-semibold text-primary' : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                    )}
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <Icon className="size-4 shrink-0" />
                      <span className="truncate">{label}</span>
                    </span>
                    <ChevronDown className={cn('size-3.5 shrink-0 transition-transform duration-150', open && 'rotate-180')} />
                  </button>
                  {open && (
                    <div id={'cms-nav-' + id} className="ml-4 space-y-0.5 border-l border-border/70 pl-2.5">
                      {children.map(sub => {
                        const subActive = isActive(pathname, sub.href);
                        return (
                          <Link
                            key={sub.href}
                            href={sub.href}
                            aria-current={subActive ? 'page' : undefined}
                            className={cn(
                              'block rounded-md px-2.5 py-1.5 text-xs transition-colors',
                              subActive ? 'bg-primary/15 font-semibold text-primary' : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                            )}
                          >
                            {sub.label}
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
        </div>

        {/* Chân Sidebar */}
        <div className="mt-6 space-y-2.5 border-t border-border pt-3">
          <Link
            href="/bai-tap"
            title={collapsed ? 'Về thư viện bài tập' : undefined}
            aria-label="Về thư viện bài tập"
            className={cn(
              'flex items-center gap-2 text-xs text-muted-foreground hover:text-primary transition-colors',
              collapsed
                ? 'h-9 w-9 mx-auto justify-center rounded-lg hover:bg-accent p-0'
                : 'px-2.5 py-1.5',
            )}
          >
            <ArrowLeft className="size-3.5 shrink-0" />
            {!collapsed && <span>Về thư viện</span>}
          </Link>

          {collapsed ? (
            <button
              type="button"
              title="Đăng xuất"
              aria-label="Đăng xuất"
              onClick={async () => {
                try {
                  await fetch('/api/v1/auth/logout', {
                    method: 'POST',
                    credentials: 'same-origin',
                    headers: { 'x-smartgym-csrf': '1' },
                  });
                } finally {
                  window.location.replace('/dang-nhap');
                }
              }}
              className="flex h-9 w-9 mx-auto items-center justify-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors cursor-pointer"
            >
              <LogOut className="size-4 shrink-0" />
            </button>
          ) : (
            <div className="px-1">
              <LogoutButton />
            </div>
          )}
        </div>
      </aside>

      {/* Main CMS content area */}
      <div className="min-w-0 flex-1 flex flex-col bg-background">
        <header className="sticky top-0 z-30 flex h-13 items-center justify-between gap-4 border-b border-border bg-background/80 backdrop-blur-md px-4 sm:px-6">
          <div className="flex items-center gap-3">
            {/* Nút menu mở trên Mobile */}
            <button
              ref={menuButton}
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-expanded={mobileOpen}
              aria-controls="cms-sidebar"
              aria-label="Mở điều hướng"
              className="rounded-lg p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground lg:hidden cursor-pointer"
            >
              <Menu className="size-5" />
            </button>

            {/* Breadcrumb kiểu Linear */}
            <div className="flex items-center gap-2">
              <span className="size-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.7)]" />
              <span className="font-mono text-xs text-muted-foreground">
                {breadcrumb}
              </span>
            </div>
          </div>

          <div className="flex min-w-0 items-center gap-3">
            <span className="hidden sm:inline-flex items-center gap-1 rounded border border-border bg-card px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
              <kbd>Ctrl</kbd>+<kbd>B</kbd> để thu gọn
            </span>

            <ThemeToggle />

            {/* User Pill */}
            <div
              title={displayName || email}
              className="flex min-w-0 items-center gap-2.5 border-l border-border pl-3"
            >
              <span
                aria-hidden="true"
                className="grid size-7.5 shrink-0 place-items-center rounded-lg bg-primary/10 border border-primary/20 text-xs font-bold font-mono text-primary"
              >
                {(displayName || email || 'A').trim().slice(0, 1).toUpperCase()}
              </span>
              <div className="hidden sm:block leading-tight">
                <span className="block max-w-40 truncate text-xs font-semibold text-foreground">
                  {displayName || 'Quản trị viên'}
                </span>
                <span className="block max-w-40 truncate text-[10px] font-mono text-muted-foreground">
                  {email || 'admin@smartgym.vn'}
                </span>
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-screen-2xl px-4 py-6 sm:px-6 flex-1">
          {children}
        </main>
      </div>
    </div>
  );
}
