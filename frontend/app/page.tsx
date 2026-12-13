import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Tile, TileLabel, TileTitle } from '../components/tiles';
import Link from 'next/link';
import { catalog, type CatalogFacets, type ExerciseCard } from './catalog';
import { PlanCard } from '../components/planner/poster';
import { coverOf, templateDays, type ProgramTemplateDto } from '../components/planner/schedule-utils';
import { publicMetadata } from './catalog-public';
import { optionalProfile } from './auth/session';
import { HomeNextSession } from '../components/home-next-session';
import { todayIn, validZone } from './workout/time';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  return publicMetadata(
    '/',
    'SmartGym — Nền tảng Tập luyện Thể hình Thông minh với AI',
    'Theo dõi buổi tập, rèn luyện theo giáo án chuẩn hóa, phân tích kỹ thuật trong Phòng tập AI và hỏi đáp cùng Trợ lý AI.',
  );
}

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
  const [profile, exercises, templates, facets] = await Promise.all([
    optionalProfile(),
    catalog('/api/v1/exercises?limit=100').then(data => data.items as ExerciseCard[]).catch(() => []),
    catalog('/api/v1/program-templates').then(data => data.items as ProgramTemplateDto[]).catch(() => [] as ProgramTemplateDto[]),
    catalog('/api/v1/exercises/facets').then(data => data as CatalogFacets).catch(() => undefined),
  ]);
  // One pick per day, the same for everyone.
  const day = Math.floor(Date.now() / 86_400_000);
  const illustrated = exercises.filter(e => e.media?.some(m => m.kind === 'IMAGE'));
  const exercise = illustrated[day % (illustrated.length || 1)];
  const program = templates[day % (templates.length || 1)];
  const byId = new Map(exercises.map(e => [e.id, e]));
  const featured = [...templates].sort((a, b) => Number(!!b.isFeatured) - Number(!!a.isFeatured) || (a.sortOrder ?? 0) - (b.sortOrder ?? 0)).slice(0, 4);
  const picks = illustrated.length ? Array.from({ length: Math.min(6, illustrated.length) }, (_, i) => illustrated[(day * 6 + i) % illustrated.length]) : [];
  const stats = [
    [facets?.total ?? exercises.length, 'Bài tập'],
    [templates.length, 'Kế hoạch mẫu'],
    [facets ? Object.keys(facets.muscleGroups).length : 0, 'Nhóm cơ'],
    [facets ? Object.keys(facets.equipment).length : 0, 'Loại dụng cụ'],
  ].filter(([n]) => Number(n) > 0);
  const steps = [
    ['01', 'Chọn kế hoạch', 'Lấy một kế hoạch mẫu hợp trình độ và dụng cụ, hoặc tự tạo kế hoạch của riêng bạn.', '/ke-hoach-tap', 'Xem kế hoạch mẫu'],
    ['02', 'Đặt lịch và tập', 'Xếp buổi tập vào lịch tuần, tập từng bài có hướng dẫn hoặc bật Phòng tập AI để đếm rep qua camera.', '/app/lich', 'Mở lịch tập'],
    ['03', 'Xem kết quả', 'Mỗi buổi được lưu lại: số hiệp, rep, khối lượng và tiến độ theo thời gian.', '/app/tien-do', 'Xem tiến độ'],
  ] as const;
  const zone = profile && validZone(profile.timeZone) ? profile.timeZone : 'Asia/Bangkok';
  const links = [
    ['/app/lich', 'Lịch tập', 'Xem và sắp xếp các buổi tập trong tuần.'],
    ['/app/tien-do', 'Tiến độ', 'Số buổi, rep, khối lượng và cân nặng theo thời gian.'],
    ['/ket-qua-tap', 'Kết quả tập', 'Xem lại từng buổi đã tập và đánh giá kỹ thuật.'],
  ] as const;
  const h2 = 'font-display text-3xl leading-tight font-bold text-foreground uppercase';
  const more = 'font-display text-xl text-primary-ink uppercase no-underline hover:underline';

  return (
    <div className="flex w-full flex-col gap-[10px]">
      <h1 className="sr-only">SmartGym: tập luyện cùng thư viện bài tập, kế hoạch và phòng tập AI</h1>
      <section className="flex flex-wrap items-center justify-between gap-4 bg-card px-5 py-6 sm:px-8">
        <p className="max-w-[60ch] text-lg text-foreground">
          <strong className="font-display text-3xl font-bold uppercase">SmartGym</strong>
          <span className="mt-1 block text-muted-foreground">Thư viện bài tập có hướng dẫn, kế hoạch tập theo trình độ và Phòng tập AI chấm động tác bằng camera. Miễn phí.</span>
        </p>
        <div className="flex flex-wrap gap-2">
          <Link href="/ke-hoach-tap" className="inline-flex h-11 items-center bg-primary px-5 font-display text-xl text-primary-foreground uppercase no-underline hover:bg-primary/85">Xem kế hoạch mẫu</Link>
          <Link href={profile ? '/app' : '/dang-ky'} className="inline-flex h-11 items-center border border-border px-5 font-display text-xl text-foreground uppercase no-underline hover:bg-muted">{profile ? 'Vào tổng quan' : 'Đăng ký'}</Link>
        </div>
      </section>
      {profile && <HomeNextSession zone={zone} today={todayIn(zone)} />}
      <div className="grid gap-[10px] lg:grid-cols-2">
      <Tile href={exercise ? `/bai-tap/${exercise.slug}` : '/bai-tap'} className="lg:row-span-2">
        {exercise && <img src={exercise.media!.find(m => m.kind === 'IMAGE')!.url} alt="" className="aspect-square w-full max-w-[340px] object-contain" />}
        <span className="text-3xl">{exercise?.nameVi ?? 'Thư viện bài tập'}</span>
        <TileLabel>{exercise ? 'Bài tập gợi ý' : 'Xem bài tập'}</TileLabel>
      </Tile>
      <Tile href={program ? `/ke-hoach-tap/${encodeURIComponent(program.id)}` : '/ke-hoach-tap'}>
        <TileTitle>{program?.title ?? 'Kế hoạch tập'}</TileTitle>
        <TileLabel>Kế hoạch gợi ý</TileLabel>
      </Tile>
      <Tile href="/app/tap-ai">
        <TileTitle>Phòng tập AI</TileTitle>
        <TileLabel>Đếm rep qua camera</TileLabel>
      </Tile>
      <Tile href="/ban-do-co-the">
        <span className="max-w-[18ch] font-display text-5xl leading-[1.15] uppercase">Chọn bài tập theo nhóm cơ <span className="text-primary">›</span></span>
      </Tile>
      <Tile href={profile ? '/ke-hoach-tap/cua-toi' : '/dang-ky'}>
        <TileTitle>{profile ? 'Kế hoạch của tôi' : 'Bắt đầu miễn phí'}</TileTitle>
        <TileLabel>{profile ? 'Tập tiếp' : 'Tạo tài khoản'}</TileLabel>
      </Tile>
      </div>

      {stats.length > 0 && (
        <dl className="grid grid-cols-2 gap-[10px] lg:grid-cols-4">
          {stats.map(([n, label]) => (
            <div key={label} className="bg-card px-3 py-5 text-center">
              <dd className="font-display text-5xl leading-tight font-bold tabular-nums text-foreground">{Number(n).toLocaleString('vi-VN')}</dd>
              <dt className="font-display text-xl text-muted-foreground uppercase">{label}</dt>
            </div>
          ))}
        </dl>
      )}

      {!profile ? (
        <section aria-labelledby="home-steps" className="bg-card p-5 sm:p-8">
          <h2 id="home-steps" className={h2}>Cách SmartGym hoạt động</h2>
          <ol className="mt-4 grid gap-[10px] md:grid-cols-3">
            {steps.map(([n, title, text, href, cta]) => (
              <li key={n} className="flex flex-col bg-muted p-5">
                <span className="font-display text-5xl leading-none font-bold text-primary-ink">{n}</span>
                <h3 className="mt-2 font-display text-2xl text-foreground uppercase">{title}</h3>
                <p className="mt-1 flex-1 text-muted-foreground">{text}</p>
                <Link href={href} className={more + ' mt-3'}>{cta} ›</Link>
              </li>
            ))}
          </ol>
        </section>
      ) : (
        <section aria-labelledby="home-steps" className="bg-card p-5 sm:p-8">
          <h2 id="home-steps" className={h2}>Tiếp tục của bạn</h2>
          <ul className="mt-4 grid gap-[10px] md:grid-cols-3">
            {links.map(([href, title, text]) => (
              <li key={href}>
                <Link href={href} className="flex h-full flex-col bg-muted p-5 no-underline hover:text-primary-ink">
                  <span className="font-display text-2xl text-foreground uppercase">{title} ›</span>
                  <span className="mt-1 text-muted-foreground">{text}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {featured.length > 0 && (
        <section aria-labelledby="home-plans" className="bg-card p-5 sm:p-8">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="home-plans" className={h2}>Kế hoạch mẫu nổi bật</h2>
            <Link href="/ke-hoach-tap" className={more}>Tất cả kế hoạch ›</Link>
          </div>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {featured.map(p => (
              <li key={p.id}>
                <Link href={`/ke-hoach-tap/${encodeURIComponent(p.id)}`} aria-label={p.title} className="block no-underline hover:opacity-90">
                  <PlanCard title={p.title} caption={p.focus} days={templateDays(p.schedule)} image={coverOf(templateDays(p.schedule), byId, p.coverImageUrl)}
                    facts={[`${p.daysPerWeek} buổi/tuần`, p.level, `${p.durationWeeks} tuần`]} badge={p.isFeatured ? 'Nổi bật' : undefined} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {picks.length > 0 && (
        <section aria-labelledby="home-exercises" className="bg-card p-5 sm:p-8">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="home-exercises" className={h2}>Bài tập gợi ý</h2>
            <Link href="/bai-tap" className={more}>Thư viện bài tập ›</Link>
          </div>
          <ul className="mt-4 grid grid-cols-2 gap-[10px] md:grid-cols-3 lg:grid-cols-6">
            {picks.map(e => (
              <li key={e.id}>
                <Link href={`/bai-tap/${e.slug}`} className="block bg-muted text-center text-foreground no-underline hover:text-primary-ink">
                  <img src={e.media.find(m => m.kind === 'IMAGE')!.url} alt="" className="aspect-square w-full bg-white object-contain" />
                  <span className="block px-2 py-2 font-display text-xl leading-tight uppercase">{e.nameVi}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
