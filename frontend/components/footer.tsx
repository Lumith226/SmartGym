import Link from 'next/link';

export function Footer() {
  const linkClass =
    'text-muted-foreground no-underline transition-colors hover:text-[#9c7200] dark:text-[#a8a49b] dark:hover:text-[#fcc100]';
  return (
    <footer className="border-t border-border bg-card/80 text-muted-foreground dark:border-white/[0.08] dark:bg-[#0b0b0a] dark:text-[#85817a]">
      <div className="mx-auto max-w-[1240px] px-4 py-10 sm:px-6 lg:px-10">
        <div className="flex flex-col items-center justify-between gap-6 border-b border-border pb-6 md:flex-row dark:border-white/[0.08]">
          <Link href="/" className="flex items-center gap-2.5 no-underline">
            <span className="flex h-8 w-8 items-center justify-center rounded-[4px] bg-[#fcc100] font-display text-xs font-black text-black">
              SG
            </span>
            <span className="font-display text-sm font-extrabold uppercase tracking-[0.1em] text-foreground dark:text-[#f3f1ec]">
              SMARTGYM
            </span>
          </Link>

          <nav aria-label="Liên kết chân trang" className="flex flex-wrap justify-center gap-6 text-[13px] font-medium">
            <Link href="/app" className={linkClass}>
              Tổng quan
            </Link>
            <Link href="/app/tap-ai" className={linkClass}>
              Phòng tập AI
            </Link>
            <Link href="/bai-tap" className={linkClass}>
              Thư viện
            </Link>
            <Link href="/ban-do-co-the" className={linkClass}>
              Bản đồ 3D
            </Link>
            <Link href="/ke-hoach-tap" className={linkClass}>
              Kế hoạch
            </Link>
            <Link href="/ket-qua-tap" className={linkClass}>
              Kết quả
            </Link>
            <Link href="/cong-cu" className={linkClass}>
              Công cụ
            </Link>
            <Link href="/hoi-dap" className={linkClass}>
              Trợ lý AI
            </Link>
          </nav>
        </div>

        <div className="mt-5 flex flex-col items-center justify-between gap-2 text-xs sm:flex-row">
          <span>© 2026 SmartGym Web.</span>
          <span className="font-mono text-[11px]">Next.js · AI Pose · RAG</span>
        </div>
      </div>
    </footer>
  );
}
