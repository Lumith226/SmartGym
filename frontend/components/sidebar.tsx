'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, Search, X } from 'lucide-react';
import { ThemeToggle } from './theme-toggle';
import { AppleHeaderSearch } from './apple-search';
import { useUiStore } from '../lib/ui-store';
import { cn } from '../lib/utils';
import { AppleAccountCurtain, UserMenu } from './user-menu';
import { NotificationBell } from '../app/notifications/views';

const NAV = [
  ['/app', 'Tổng quan'],
  ['/bai-tap', 'Bài tập'],
  ['/ke-hoach-tap', 'Kế hoạch tập'],
  ['/app/lich', 'Lịch tập'],
  ['/app/tap-ai', 'Phòng tập AI'],
  ['/app/tien-do', 'Tiến độ'],
  ['/hoi-dap', 'Hỏi đáp'],
] as const;
/** Pages without room in the top bar; also listed in the footer. */
const MORE = [
  ['/ban-do-co-the', 'Bản đồ cơ thể'],
  ['/cong-cu', 'Công cụ'],
] as const;

/** Top bar of the user pages. */
export function Sidebar() {
  const pathname = usePathname();
  const { activePanel, closePanels, searchOpen, setSearchOpen, toggleSearch } = useUiStore();
  const [menuOpen, setMenuOpen] = React.useState(false);

  React.useEffect(() => { setMenuOpen(false); closePanels(); }, [pathname, closePanels]);
  React.useEffect(() => { if (activePanel) setMenuOpen(false); }, [activePanel]);
  React.useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') { e.preventDefault(); toggleSearch(); }
      else if (e.key === 'Escape') { setMenuOpen(false); closePanels(); }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggleSearch, closePanels]);

  const isActive = (href: string) => href === '/app' ? pathname === '/app'
    : href === '/app/tien-do' ? ['/app/tien-do', '/ket-qua-tap'].some(p => pathname === p || pathname.startsWith(p + '/'))
    : pathname === href || pathname.startsWith(href + '/');
  const link = (href: string, label: string, className: string) => (
    <Link key={href} href={href} aria-current={isActive(href) ? 'page' : undefined}
      className={cn('font-display font-normal whitespace-nowrap uppercase no-underline', isActive(href) ? 'text-primary-ink' : 'text-foreground hover:text-primary-ink', className)}>
      {label}
    </Link>
  );
  const icon = 'inline-flex size-10 cursor-pointer items-center justify-center rounded-full text-muted-foreground hover:text-foreground';

  return (
    <header className="fixed top-0 right-0 left-0 z-50 text-foreground">
      <div className="border-b border-border bg-background">
        <div className="mx-auto flex h-[70px] w-full max-w-(--content-max) items-center gap-3 px-3 min-[1344px]:px-0">
          <Link href="/" aria-label="SmartGym Trang chủ" className="shrink-0 flex h-[50px] w-[140px] items-center justify-center bg-primary font-display text-[34px] font-extrabold text-primary-foreground uppercase no-underline">
            SmartGym
          </Link>
          <nav aria-label="Điều hướng chính" className="ml-6 hidden h-full items-center gap-5 lg:flex xl:ml-11 xl:gap-10">
            {NAV.map(([href, label]) => link(href, label, 'text-[19px] xl:text-[22px]'))}
          </nav>
          <div className="ml-auto flex items-center gap-0.5">
            <button type="button" onClick={() => { setMenuOpen(false); toggleSearch(); }} aria-label="Tìm kiếm nhanh (Ctrl+K)" aria-expanded={searchOpen} title="Tìm kiếm nhanh (Ctrl+K)" className={icon}>
              {searchOpen ? <X size={20} aria-hidden="true" /> : <Search size={20} aria-hidden="true" />}
            </button>
            <ThemeToggle className="border-transparent bg-transparent" />
            <NotificationBell />
            <UserMenu align="bottom" />
            <button type="button" onClick={() => { closePanels(); setMenuOpen(v => !v); }} aria-label={menuOpen ? 'Đóng menu' : 'Mở thanh chức năng'} aria-expanded={menuOpen} className={cn(icon, 'lg:hidden')}>
              {menuOpen ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
            </button>
          </div>
        </div>
        {menuOpen && (
          <nav aria-label="Menu di động" className="max-h-[calc(100dvh-70px)] divide-y divide-border overflow-y-auto border-t border-border bg-card px-4 lg:hidden">
            {[...NAV, ...MORE].map(([href, label]) => link(href, label, 'block py-3 text-lg'))}
          </nav>
        )}
      </div>
      <AppleHeaderSearch open={searchOpen} onOpenChange={setSearchOpen} />
      <AppleAccountCurtain />
    </header>
  );
}
