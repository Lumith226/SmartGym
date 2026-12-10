import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, ArrowUpRight, CalendarDays, ChartNoAxesCombined, ScanLine, ShieldCheck } from 'lucide-react';
import { ThemeToggle } from '../../components/theme-toggle';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: 'no-referrer' };

const features = [
  { icon: CalendarDays, title: 'Kế hoạch của bạn', text: 'Chọn giáo án, sắp xếp lịch và ghi lại từng buổi tập.' },
  { icon: ScanLine, title: 'Tập cùng AI', text: 'Phân tích kỹ thuật qua camera hoặc video ở bài tập được hỗ trợ.' },
  { icon: ChartNoAxesCombined, title: 'Thấy rõ tiến bộ', text: 'Theo dõi lịch sử tập luyện và điều chỉnh theo mục tiêu.' },
];

export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-background text-foreground selection:bg-primary/30">
      <div className="grid min-h-dvh lg:grid-cols-[1fr_1.05fr]">
        <aside aria-label="Giới thiệu SmartGym" className="relative hidden overflow-hidden border-r border-white/10 bg-[#10110f] text-[#f3f1ec] lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_0%_100%,rgba(230,45,45,0.12),transparent_65%)]" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-[0.035] [background-image:linear-gradient(#fff_1px,transparent_1px),linear-gradient(90deg,#fff_1px,transparent_1px)] [background-size:48px_48px]" />
          <Link href="/" aria-label="SmartGym Trang chủ" className="relative inline-flex w-fit items-center gap-3 no-underline">
            <span className="grid size-10 place-items-center rounded-lg bg-primary text-sm font-black text-primary-foreground">SG</span>
            <span className="text-lg font-extrabold tracking-wider text-white">SMARTGYM</span>
          </Link>
          <div className="relative my-12 max-w-lg space-y-10">
            <div className="space-y-5">
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-primary">Mỗi buổi tập, một bước tiến</p>
              <h2 className="font-display text-4xl font-extrabold leading-[1.12] tracking-tight xl:text-5xl">Bắt đầu hôm nay.<br /><span className="text-primary">Tiến bộ mỗi ngày.</span></h2>
              <p className="max-w-sm text-base leading-relaxed text-white/60">Một không gian cho kế hoạch, kỹ thuật và hành trình tập luyện của riêng bạn.</p>
            </div>
            <div className="space-y-6">
              {features.map(({ icon: Icon, title, text }) => <div key={title} className="flex gap-4">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-primary"><Icon className="size-5" aria-hidden="true" /></span>
                <div className="space-y-1"><p className="text-sm font-semibold">{title}</p><p className="text-sm leading-relaxed text-white/55">{text}</p></div>
              </div>)}
            </div>
          </div>
          <div className="relative flex items-center justify-between gap-4 border-t border-white/10 pt-6 text-xs text-white/50">
            <span className="inline-flex items-center gap-2"><ShieldCheck className="size-4 text-primary" aria-hidden="true" />Không gian tập luyện cá nhân</span>
            <Link href="/" className="inline-flex items-center gap-1 text-white/70 hover:text-white">Khám phá SmartGym <ArrowUpRight className="size-3.5" aria-hidden="true" /></Link>
          </div>
        </aside>
        <section aria-label="Biểu mẫu xác thực" className="flex min-w-0 flex-col">
          <header className="flex items-center justify-between gap-4 p-5 sm:p-7">
            <Link href="/" className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"><ArrowLeft className="size-4" aria-hidden="true" />Trang chủ</Link>
            <ThemeToggle withTooltip />
          </header>
          <div className="flex flex-1 items-center justify-center px-5 py-8 sm:px-10 sm:py-12">
            <div className="w-full max-w-[440px]">
              <div className="mb-7 flex items-center gap-2 lg:hidden"><span className="grid size-8 place-items-center rounded-lg bg-primary text-xs font-black text-primary-foreground">SG</span><span className="font-bold tracking-wide">SMARTGYM</span></div>
              {children}
            </div>
          </div>
          <footer className="px-5 pb-6 text-center text-xs text-muted-foreground">© 2026 SmartGym · Đồng hành cùng từng buổi tập</footer>
        </section>
      </div>
    </div>
  );
}
