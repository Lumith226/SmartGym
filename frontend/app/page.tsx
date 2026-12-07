import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowRight, Check, Search } from 'lucide-react';
import { publicMetadata } from './catalog-public';
import { optionalProfile } from './auth/session';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  return publicMetadata(
    '/',
    'SmartGym — Nền tảng Tập luyện Thể hình Thông minh với AI',
    'Theo dõi buổi tập, rèn luyện theo giáo án chuẩn hóa, phân tích kỹ thuật trong Phòng tập AI và hỏi đáp cùng Trợ lý AI.',
  );
}

const programShowcase = [
  {
    level: 'CƠ BẢN – TRUNG BÌNH',
    title: 'Full Body · 3 buổi',
    subtitle: 'Kích hoạt toàn bộ nhóm cơ lớn 3 lần/tuần với 48 giờ phục hồi tối ưu.',
    days: '3 ngày / tuần',
    duration: '45 phút',
    focus: 'Toàn thân · Sức mạnh',
  },
  {
    level: 'TRUNG BÌNH',
    title: 'Upper / Lower · 4 buổi',
    subtitle: 'Tách riêng thân trên và thân dưới để tối đa hóa khối lượng tập mỗi nhóm cơ.',
    days: '4 ngày / tuần',
    duration: '50 phút',
    focus: 'Tăng cơ · Cân đối',
    featured: true,
  },
  {
    level: 'NÂNG CAO',
    title: 'Push / Pull / Legs · 5 buổi',
    subtitle: 'Phân chia nhóm đẩy, kéo và chân chuyên sâu cho người tập có kinh nghiệm.',
    days: '5 ngày / tuần',
    duration: '55 phút',
    focus: 'Hypertrophy · Chuyên sâu',
  },
];

export default async function Home({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  const params = searchParams ? await searchParams : {};
  const hasLibraryQuery = ['muscleGroupId', 'equipmentId', 'q', 'difficulty'].some((key) => {
    const value = params[key];
    return Array.isArray(value) ? value.some(Boolean) : Boolean(value);
  });
  if (hasLibraryQuery) {
    const query = new URLSearchParams();
    for (const key of ['muscleGroupId', 'equipmentId', 'q', 'difficulty']) {
      const value = params[key];
      if (typeof value === 'string' && value) query.set(key, value);
    }
    redirect('/bai-tap?' + query.toString());
  }
  const profile = await optionalProfile();

  return (
    <div className="w-full overflow-x-clip bg-card dark:bg-[#0b0b0a] text-foreground dark:text-[#f3f1ec]">
      {/* ─── SECTION 1: BOOSTCAMP FULL-BLEED OBSIDIAN HERO ─── */}
      <section className="relative flex min-h-[calc(100dvh-72px)] flex-col items-center justify-center overflow-hidden bg-card dark:bg-[#0b0b0a] px-4 py-14 text-center sm:px-6 sm:py-20 lg:px-10">
        {/* Subtle radial stadium spotlight + dark architectural grid */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 70% 55% at 50% 38%, rgba(252,193,0,0.14) 0%, transparent 70%)',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.07] dark:opacity-[0.04]"
          style={{
            backgroundImage:
              'linear-gradient(to right, var(--foreground) 1px, transparent 1px), linear-gradient(to bottom, var(--foreground) 1px, transparent 1px)',
            backgroundSize: '64px 64px',
          }}
        />

        <div className="relative z-10 mx-auto flex max-w-[1320px] flex-col items-center">
          {/* Boostcamp Social Proof Eyebrow */}
          <div
            className="bc-up inline-flex flex-wrap items-center justify-center gap-2.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground dark:text-[#a8a49b]"
            style={{ '--bc-delay': '0.05s' } as React.CSSProperties}
          >
            <span>SMARTGYM AI TRAINING</span>
            <span className="text-foreground/25">|</span>
            <span>AI POSE 2D · THƯ VIỆN 3D · TRỢ LÝ RAG</span>
          </div>

          {/* Boostcamp Condensed 2-Line Display H1 */}
          <h1
            className="mt-7 font-display font-black uppercase tracking-[-0.02em] text-foreground dark:text-[#f3f1ec] text-balance"
            style={{
              fontSize: 'clamp(27px, 5.2vw, 84px)',
              lineHeight: 1.04,
            }}
          >
            <span className="bc-line-clip text-balance sm:whitespace-nowrap">
              <span style={{ '--bc-delay': '0.2s' } as React.CSSProperties}>
                NỀN TẢNG TẬP LUYỆN
              </span>
            </span>
            <span className="bc-line-clip text-balance sm:whitespace-nowrap">
              <span style={{ '--bc-delay': '0.29s' } as React.CSSProperties}>
                NGƯỜI TẬP <span className="text-primary-ink">THỰC SỰ</span> CẦN.
              </span>
            </span>
          </h1>

          <p
            className="bc-up mt-7 max-w-[540px] text-base leading-[1.6] text-muted-foreground dark:text-[#a8a49b] sm:text-lg"
            style={{ '--bc-delay': '0.5s' } as React.CSSProperties}
          >
            Ghi lại buổi tập, theo sát giáo án chuẩn hóa và phân tích kỹ thuật qua camera. Tất cả trên một nền tảng.
          </p>

          {/* Dual Boostcamp Action Buttons */}
          <div
            className="bc-up mt-9 flex flex-wrap items-center justify-center gap-3"
            style={{ '--bc-delay': '0.62s' } as React.CSSProperties}
          >
            {profile ? (
              <>
                <Link
                  href="/app/tap-ai"
                  className="group bc-cta-sheen inline-flex h-12 items-center gap-2 rounded-[4px] bg-[#fcc100] px-7 text-[15px] font-semibold text-black no-underline transition-colors hover:bg-[#ffd429]"
                >
                  <span>Vào Phòng tập AI</span>
                  <ArrowRight size={16} aria-hidden="true" className="transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1" />
                </Link>
                <Link
                  href="/ke-hoach-tap"
                  className="inline-flex h-12 items-center gap-2 rounded-[4px] border border-border bg-muted dark:border-white/15 dark:bg-[#1f1f1f] px-6 text-[15px] font-semibold text-foreground no-underline transition-colors hover:bg-accent dark:text-white dark:hover:bg-[#2a2a2a]"
                >
                  <span>Xem kế hoạch tập</span>
                </Link>
              </>
            ) : (
              <>
                <Link
                  href="/dang-ky"
                  className="group bc-cta-sheen inline-flex h-12 items-center gap-2 rounded-[4px] bg-[#fcc100] px-7 text-[15px] font-semibold text-black no-underline transition-colors hover:bg-[#ffd429]"
                >
                  <span>Bắt đầu miễn phí</span>
                  <ArrowRight size={16} aria-hidden="true" className="transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1" />
                </Link>
                <Link
                  href="/bai-tap"
                  className="inline-flex h-12 items-center gap-2 rounded-[4px] border border-border bg-muted dark:border-white/15 dark:bg-[#1f1f1f] px-6 text-[15px] font-semibold text-foreground no-underline transition-colors hover:bg-accent dark:text-white dark:hover:bg-[#2a2a2a]"
                >
                  <span>Khám phá thư viện</span>
                </Link>
              </>
            )}
          </div>
        </div>
      </section>

      {/* ─── SECTION 2: BOOSTCAMP #F3F1EC LIGHT 4-COLUMN FEATURE BAND WITH FLOATING DARK WIDGETS ─── */}
      <section className="relative bg-background dark:bg-[#171716] pt-20 pb-32 text-foreground sm:pt-24 sm:pb-40">
        <div className="mx-auto max-w-[1240px] px-4 sm:px-6 lg:px-10">
          <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-7">
            {/* Column 1: AI Pose & Log */}
            <Link href="/app/tap-ai" data-bc-reveal="" data-bc-delay="0ms" className="group block text-left no-underline">
              <div className="flex h-[74px] items-center justify-between rounded-[10px] border border-white/[0.08] bg-[#161615] px-4 text-white transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-translate-y-1">
                <div className="flex items-center gap-3">
                  <span className="flex h-7 w-7 items-center justify-center rounded-[4px] bg-white/10 text-[#fcc100]">
                    <Check size={14} strokeWidth={3} aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-[13px] font-bold leading-tight text-white tabular-nums">12 rep · Chuẩn</p>
                    <p className="mt-0.5 text-[11px] text-[#8f8c85]">Hiệp 1 · Squat ở Phòng tập AI</p>
                  </div>
                </div>
                <span className="font-mono text-[11px] tabular-nums text-[#8f8c85]">01:48</span>
              </div>
              <div className="mt-7 border-t border-border pt-5">
                <h2 className="text-[18px] font-bold tracking-tight text-foreground transition-colors group-hover:text-primary-ink">
                  Phân tích &amp; ghi buổi tập
                </h2>
                <p className="mt-2 text-[14px] leading-[1.6] text-muted-foreground">
                  Bật camera để đếm rep, kiểm tra góc khớp theo thời gian thực và lưu thẳng vào nhật ký tập.
                </p>
              </div>
            </Link>

            {/* Column 2: Follow Proven Programs */}
            <Link href="/ke-hoach-tap" data-bc-reveal="" data-bc-delay="80ms" className="group block text-left no-underline">
              <div className="flex h-[74px] items-center justify-between rounded-[10px] border border-white/[0.08] bg-[#161615] px-4 text-white transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-translate-y-1">
                <div className="flex items-center gap-3">
                  <span className="flex h-8 w-8 items-center justify-center rounded-[4px] bg-[#262624] font-display text-[11px] font-black text-[#fcc100]">
                    PPL
                  </span>
                  <div>
                    <p className="text-[13px] font-bold leading-tight text-white">Push / Pull / Legs</p>
                    <p className="mt-0.5 text-[11px] tabular-nums text-[#8f8c85]">5 buổi/tuần · 55 phút</p>
                  </div>
                </div>
                <span className="text-[12px] font-bold text-[#fcc100]">Tập</span>
              </div>
              <div className="mt-7 border-t border-border pt-5">
                <h2 className="text-[18px] font-bold tracking-tight text-foreground transition-colors group-hover:text-primary-ink">
                  Theo sát giáo án chuẩn
                </h2>
                <p className="mt-2 text-[14px] leading-[1.6] text-muted-foreground">
                  Chọn ngay lộ trình Full Body, Upper/Lower hoặc PPL với số hiệp, số rep và thời gian nghỉ rõ ràng.
                </p>
              </div>
            </Link>

            {/* Column 3: Build & Auto-Schedule */}
            <Link href="/app/lich" data-bc-reveal="" data-bc-delay="160ms" className="group block text-left no-underline">
              <div className="flex h-[74px] items-center justify-between rounded-[10px] border border-white/[0.08] bg-[#161615] px-4 text-white transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-translate-y-1">
                <div>
                  <p className="text-[13px] font-bold leading-tight text-white">Lịch lặp tự động</p>
                  <p className="mt-0.5 text-[11px] tabular-nums text-[#8f8c85]">Cuốn chiếu 5 tuần không trùng giờ</p>
                </div>
                <span className="flex h-6 w-10 items-center justify-end rounded-full bg-[#fcc100] p-0.5">
                  <span className="h-5 w-5 rounded-full bg-white shadow-xs" />
                </span>
              </div>
              <div className="mt-7 border-t border-border pt-5">
                <h2 className="text-[18px] font-bold tracking-tight text-foreground transition-colors group-hover:text-primary-ink">
                  Tự thiết kế lịch tập
                </h2>
                <p className="mt-2 text-[14px] leading-[1.6] text-muted-foreground">
                  Tùy chỉnh bài tập từng ngày, quản lý chương trình riêng và nhận nhắc lịch trước giờ tập.
                </p>
              </div>
            </Link>

            {/* Column 4: Measure Progress */}
            <Link href="/app" data-bc-reveal="" data-bc-delay="240ms" className="group block text-left no-underline">
              <div className="flex h-[74px] items-center gap-3.5 rounded-[10px] border border-white/[0.08] bg-[#161615] px-4 text-white transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-translate-y-1">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-[3px] border-[#fcc100] font-mono text-[11px] font-bold tabular-nums text-[#fcc100]">
                  94
                </span>
                <div>
                  <p className="text-[15px] font-bold leading-tight text-white tabular-nums">94.0</p>
                  <p className="mt-0.5 text-[11px] text-[#8f8c85]">Điểm kỹ thuật · Ổn định</p>
                </div>
              </div>
              <div className="mt-7 border-t border-border pt-5">
                <h2 className="text-[18px] font-bold tracking-tight text-foreground transition-colors group-hover:text-primary-ink">
                  Đo lường tiến độ rõ ràng
                </h2>
                <p className="mt-2 text-[14px] leading-[1.6] text-muted-foreground">
                  Theo dõi số buổi, tổng rep, khối lượng tạ và chỉ số BMI/TDEE xuyên suốt từng tuần tập.
                </p>
              </div>
            </Link>
          </div>
        </div>
      </section>

      {/* ─── SECTION 3: BOOSTCAMP DIAGONAL CUT INTO DARK PROGRAM SHOWCASE ─── */}
      <section
        data-bc-wipe=""
        className="relative -mt-16 bg-[#e9e5db] dark:bg-[#0b0b0a] pt-28 pb-24 text-foreground sm:-mt-20 sm:pt-36"
        style={{ clipPath: 'polygon(0 14vh, 100% 0, 100% 100%, 0 100%)' }}
      >
        <div className="mx-auto max-w-[1240px] px-4 sm:px-6 lg:px-10">
          {/* Asymmetric Header */}
          <div data-bc-reveal="" className="grid items-end gap-8 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <h2
                className="font-display font-black uppercase tracking-[-0.01em] text-foreground text-balance"
                style={{
                  fontSize: 'clamp(34px, 4.4vw, 62px)',
                  lineHeight: 1.06,
                }}
              >
                CHỌN GIÁO ÁN PHÙ HỢP
                <br />
                MỤC TIÊU CỦA BẠN
              </h2>
            </div>
            <div className="space-y-4 lg:col-span-5">
              <p className="text-[15px] leading-[1.6] text-muted-foreground">
                Dù bạn tập tại nhà không cần dụng cụ hay tập gym chuyên sâu, SmartGym đều có lộ trình chi tiết kèm hướng dẫn từng bài tập.
              </p>
              <Link
                href="/ke-hoach-tap"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary-ink no-underline hover:underline"
              >
                <span>Mở toàn bộ giáo án</span>
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
          </div>

          {/* Boostcamp Program Cards (Hairline 1px borders, rounded-[10px], featured hierarchy) */}
          <div className="mt-12 grid gap-5 md:grid-cols-[1fr_1.18fr_1fr]">
            {programShowcase.map((prog, idx) => (
              <Link
                key={prog.title}
                href="/ke-hoach-tap"
                data-bc-reveal=""
                data-bc-delay={`${idx * 90}ms`}
                className={`bc-spotlight group flex flex-col justify-between rounded-[10px] border bg-card dark:bg-[#151514] p-7 no-underline transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-1 ${
                  prog.featured
                    ? 'border-[#fcc100]/70 dark:border-[#fcc100]/50'
                    : 'border-border hover:border-foreground/30 dark:border-white/[0.1] dark:hover:border-white/25'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-primary-ink">
                      {prog.level}
                    </span>
                    {prog.featured && (
                      <span className="rounded-[4px] bg-[#fcc100] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-black">
                        Phổ biến
                      </span>
                    )}
                  </div>
                  <h3 className="mt-3 text-xl font-bold tracking-tight text-foreground transition-colors group-hover:text-primary-ink">
                    {prog.title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
                    {prog.subtitle}
                  </p>
                </div>

                <div className="mt-8 flex items-center justify-between border-t border-border pt-4 font-mono text-xs tabular-nums text-muted-foreground dark:border-white/[0.08]">
                  <span>{prog.days} · {prog.duration}</span>
                  <span className="font-semibold text-foreground transition-colors group-hover:text-primary-ink">
                    Xem lịch →
                  </span>
                </div>
              </Link>
            ))}
          </div>

          {/* Quick Exercise Search Bar (Boostcamp /programs style) */}
          <div data-bc-reveal="" className="bc-spotlight mt-14 rounded-[10px] border border-border bg-card dark:border-white/[0.08] dark:bg-[#131312] p-6 sm:p-8">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-primary-ink">
                  • THƯ VIỆN GIẢI PHẪU
                </span>
                <h3 className="mt-1 text-xl font-bold tracking-tight text-foreground">
                  Tra cứu nhanh bài tập theo tên hoặc nhóm cơ
                </h3>
              </div>

              <form
                action="/bai-tap"
                method="get"
                className="flex w-full min-w-0 items-center gap-2 rounded-[4px] border border-border bg-background dark:border-white/[0.1] dark:bg-[#1a1a1a] p-1.5 lg:max-w-lg"
              >
                <label htmlFor="home-exercise-search" className="sr-only">
                  Tìm kiếm bài tập
                </label>
                <Search size={16} className="ml-2 shrink-0 text-muted-foreground" aria-hidden="true" />
                <input
                  id="home-exercise-search"
                  type="search"
                  name="q"
                  placeholder="Tìm Squat, Chống đẩy, Plank, Kéo xà..."
                  className="h-9 min-w-0 flex-1 bg-transparent px-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
                />
                <button
                  type="submit"
                  className="h-9 shrink-0 cursor-pointer rounded-[4px] bg-[#fcc100] px-4 text-sm font-semibold text-black transition-colors hover:bg-[#ffd429] sm:px-5"
                >
                  Tìm kiếm
                </button>
              </form>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
