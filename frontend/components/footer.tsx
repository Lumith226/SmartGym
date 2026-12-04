import Link from 'next/link';
import { CONTENT_WIDTH } from './layout-width';

export function Footer() {
  return (
    <footer className="border-t border-border text-muted-foreground">
      <div className={`${CONTENT_WIDTH} flex flex-wrap items-center justify-between gap-3 py-4 text-xs`}>
        <span>© 2026 SmartGym Web</span>
        <nav aria-label="Điều hướng chân trang" className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Link href="/bai-tap" className="hover:text-foreground hover:underline">Thư viện bài tập</Link>
          <Link href="/ke-hoach-tap" className="hover:text-foreground hover:underline">Kế hoạch tập</Link>
        </nav>
      </div>
    </footer>
  );
}
