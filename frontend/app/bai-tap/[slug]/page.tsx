import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { AlertTriangle, ArrowLeft, Camera, Dumbbell, MessageSquare } from 'lucide-react';
import { catalog, readExercise, type TaxonomyItem } from '../../catalog';
import { allowedMedia, publicMetadata } from '../../catalog-public';
import { ExerciseMedia } from '../../exercise-media';
import { ExerciseProfileDetails } from '../../exercise-profile-details';
import { readExercisePoseLinks } from '../../exercise-pose';
import { Button } from '../../../components/ui/button';
import {
  cleanWikiText,
  ExerciseDifficultyBars,
  WORKOUT_TYPE_LABELS,
  FOCUS_AREA_LABELS,
} from '../../../components/exercise-visuals';
import { QuickWorkoutButton } from './quick-workout-button';
import {
  ExerciseHeroVisual,
  ExerciseMotionGallery,
  type MotionFrame,
} from './exercise-motion-player';
import { DIFFICULTY_LEVELS } from '../exercise-library-constants';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  try {
    const result = await readExercise((await params).slug);
    if (result.type === 'published') {
      const { exercise } = result;
      return publicMetadata('/bai-tap/' + exercise.slug, exercise.nameVi + ' — SmartGym', exercise.summary);
    }
  } catch {
    // Keep metadata available when Catalog is unreachable.
  }
  return publicMetadata(undefined, 'Chi tiết bài tập — SmartGym', 'Hướng dẫn tập luyện trong thư viện SmartGym.');
}

async function taxonomy(path: string): Promise<TaxonomyItem[]> {
  return catalog(path).then(data => data.items).catch(() => []);
}

export default async function ExercisePage({ params }: Props) {
  const { slug } = await params;
  const result = await readExercise(slug);
  if (result.type === 'missing') notFound();
  if (result.type === 'alias') permanentRedirect('/bai-tap/' + result.slug);
  const { exercise } = result;
  const [groups, equipment, poseLinks] = await Promise.all([
    taxonomy('/api/v1/muscle-groups'),
    taxonomy('/api/v1/equipment'),
    readExercisePoseLinks(),
  ]);

  const poseId = Object.hasOwn(poseLinks, exercise.id) ? poseLinks[exercise.id] : undefined;
  const media = allowedMedia(exercise.media);
  const imageOrder = { main: 0, start: 0, peak: 1 };
  const images = media
    .filter(item => item.kind === 'IMAGE')
    .sort((a, b) => (a.role ? imageOrder[a.role] : 2) - (b.role ? imageOrder[b.role] : 2));
  const videos = media.filter(item => item.kind === 'VIDEO');
  const motionFrames: MotionFrame[] = images.map((item, idx) => ({
    url: item.url,
    altText: item.altText,
    label:
      item.role === 'start' || idx === 0
        ? 'Tư thế bắt đầu'
        : item.role === 'peak' || idx === 1
          ? 'Tư thế đỉnh động tác'
          : `Góc nhìn ${idx + 1}`,
  }));
  const { workoutType, focusArea, difficulty, levelSets, restSeconds } = exercise;

  const primaryMuscleNames = exercise.primaryMuscleIds
    .map(id => groups.find(g => g.id === id)?.labelVi)
    .filter((v): v is string => Boolean(v));
  const secondaryMuscleNames = exercise.secondaryMuscleIds
    .map(id => groups.find(g => g.id === id)?.labelVi)
    .filter((v): v is string => Boolean(v));
  const equipmentNames = exercise.equipmentIds
    .map(id => equipment.find(e => e.id === id)?.labelVi)
    .filter((v): v is string => Boolean(v));

  // Tách sạch tên tiếng Việt và phụ đề tiếng Anh, tuyệt đối không lặp 2 lần
  const rawVi = exercise.nameVi.trim();
  const rawEn = exercise.nameEn?.trim() || '';
  const escapedEn = rawEn.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const displayNameVi = rawEn
    ? rawVi.replace(new RegExp(`\\s*\\(${escapedEn}\\)\\s*$`, 'i'), '').trim()
    : rawVi;
  const showSubtitleEn = Boolean(rawEn && rawEn.toLowerCase() !== displayNameVi.toLowerCase());

  const techSpecs: [string, string][] = [
    ['Loại hình', workoutType ? WORKOUT_TYPE_LABELS[workoutType] : 'Tổng hợp'],
    ['Vùng tác động', focusArea ? FOCUS_AREA_LABELS[focusArea] : 'Đa nhóm cơ'],
    ['Độ khó', DIFFICULTY_LEVELS.find(level => level.id === difficulty)?.label ?? 'Chưa phân cấp'],
    ['Nhóm cơ chính', primaryMuscleNames.join(', ') || 'Toàn thân'],
    ['Dụng cụ', equipmentNames.join(', ') || 'Không cần dụng cụ'],
    [
      'Nghỉ giữa hiệp',
      restSeconds !== undefined
        ? restSeconds === 0
          ? 'Không nghỉ'
          : `${restSeconds} giây`
        : '60–90 giây',
    ],
    ...(levelSets ? [['Số hiệp gợi ý', `${levelSets[0]} / ${levelSets[1]} / ${levelSets[2]} hiệp`] as [string, string]] : []),
  ];

  return (
    <article className="mx-auto w-full max-w-[1240px] space-y-6 px-4 pt-6 pb-20 sm:px-6 lg:px-10">
      {/* Breadcrumb nằm gọn trên nền trang */}
      <nav
        aria-label="Đường dẫn điều hướng"
        className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"
      >
        <Link
          href="/bai-tap"
          className="inline-flex items-center gap-1.5 text-muted-foreground no-underline transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          <span>Thư viện bài tập</span>
        </Link>
        {primaryMuscleNames[0] && (
          <>
            <span aria-hidden="true">›</span>
            <Link
              href={'/bai-tap?muscleGroupId=' + encodeURIComponent(exercise.primaryMuscleIds[0])}
              className="text-muted-foreground no-underline transition-colors hover:text-foreground"
            >
              {primaryMuscleNames[0]}
            </Link>
          </>
        )}
        <span aria-hidden="true">›</span>
        <span className="font-medium text-foreground">{displayNameVi}</span>
      </nav>

      {/* ─── HERO CARD (Đồng bộ 1 ngôn ngữ bề mặt với các Card 8/4 bên dưới) ─── */}
      <header className="grid gap-6 rounded-[10px] border border-border bg-card p-5 sm:p-6 md:grid-cols-[260px_minmax(0,1fr)] md:items-stretch lg:grid-cols-[300px_minmax(0,1fr)]">
        {motionFrames.length > 0 ? (
          <ExerciseHeroVisual frames={motionFrames} nameVi={displayNameVi} />
        ) : (
          <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2.5 rounded-[8px] border border-border bg-muted/45 px-4 text-center md:aspect-auto md:h-full md:min-h-[210px] dark:bg-white/[0.03]">
            <span className="flex h-11 w-11 items-center justify-center rounded-[8px] border border-border bg-card text-muted-foreground">
              <Dumbbell size={20} strokeWidth={1.75} aria-hidden="true" />
            </span>
            <span className="font-mono text-[11px] font-medium text-muted-foreground">
              Chưa có ảnh minh họa
            </span>
          </div>
        )}

        <div className="flex min-w-0 flex-col justify-between gap-4 py-0.5">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              {workoutType && (
                <Link
                  href={'/bai-tap?workoutType=' + workoutType}
                  className="rounded-[4px] bg-[#fcc100]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#8a6500] no-underline dark:text-[#fcc100]"
                >
                  {WORKOUT_TYPE_LABELS[workoutType]}
                </Link>
              )}
              {poseId && (
                <span className="rounded-[4px] bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                  AI POSE
                </span>
              )}
              {difficulty && (
                <span className="inline-flex items-center gap-2 tabular-nums text-xs text-muted-foreground">
                  Độ khó <ExerciseDifficultyBars level={difficulty} />
                </span>
              )}
            </div>

            <div>
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl lg:text-4xl">
                {displayNameVi}
              </h1>
              {showSubtitleEn && (
                <p lang="en" className="mt-1 text-sm text-muted-foreground">
                  {rawEn}
                </p>
              )}
            </div>

            <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              {cleanWikiText(exercise.summary)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            {poseId && (
              <Button
                asChild
                className="h-10 rounded-[4px] bg-[#fcc100] px-5 text-sm font-semibold text-black hover:bg-[#ffd429]"
              >
                <Link href={'/app/tap-ai?exercise=' + encodeURIComponent(poseId)}>
                  <Camera className="size-4" aria-hidden="true" />
                  <span>Tập trong Phòng tập AI</span>
                </Link>
              </Button>
            )}
            <QuickWorkoutButton
              exerciseId={exercise.id}
              slug={exercise.slug}
              nameVi={displayNameVi}
              defaultSets={levelSets?.[0] ?? 3}
              restSeconds={restSeconds ?? 60}
              poseId={poseId}
              primary={!poseId}
            />
            <Button asChild variant="outline" className="h-10 rounded-[4px] px-4 text-sm">
              <Link
                href={
                  '/hoi-dap?' +
                  new URLSearchParams({
                    prompt: `Hướng dẫn chi tiết kỹ thuật chuẩn, nhịp thở và 3 lỗi sai thường gặp nhất khi tập bài "${displayNameVi}"${primaryMuscleNames.length ? ` (nhóm cơ chính: ${primaryMuscleNames.join(', ')})` : ''}. Nếu thấy đau khớp thì nên điều chỉnh thế nào?`,
                  }).toString()
                }
              >
                <MessageSquare className="size-4" aria-hidden="true" />
                <span>Hỏi AI Coach</span>
              </Link>
            </Button>
          </div>
        </div>
      </header>

      {/* ─── BỐ CỤC 2 CỘT BẤT ĐỐI XỨNG (lg:grid-cols-12) + THỨ TỰ MOBILE CHUẨN ─── */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          {/* CỘT TRÁI (Phần 1): Cách thực hiện + Lỗi thường gặp + Media + Đặc điểm */}
          <div className="min-w-0 space-y-6 lg:col-span-8 lg:col-start-1">
            {exercise.instructions.length > 0 && (
              <section className="overflow-hidden rounded-[10px] border border-border bg-card">
                <h2 className="border-b border-border px-5 py-3.5 text-base font-bold tracking-tight text-foreground">
                  Cách thực hiện
                </h2>
                <ol role="list" className="divide-y divide-border">
                  {exercise.instructions.map((step, index) => (
                    <li
                      key={index}
                      className="grid grid-cols-[1.75rem_1fr] items-start gap-3.5 px-5 py-3.5 text-sm leading-relaxed text-foreground"
                    >
                      <span
                        aria-hidden="true"
                        className="grid size-7 place-items-center rounded-[4px] bg-muted font-mono text-xs font-semibold tabular-nums text-foreground"
                      >
                        {index + 1}
                      </span>
                      <span>{cleanWikiText(step)}</span>
                    </li>
                  ))}
                </ol>
              </section>
            )}

            {!!exercise.commonMistakes?.length && (
              <section className="overflow-hidden rounded-[10px] border border-border bg-card">
                <h2 className="border-b border-border px-5 py-3.5 text-base font-bold tracking-tight text-foreground">
                  Lỗi thường gặp
                </h2>
                <ul className="divide-y divide-border">
                  {exercise.commonMistakes.map((item, index) => (
                    <li
                      key={index}
                      className="flex items-start gap-3 px-5 py-3.5 text-sm leading-relaxed text-foreground/90"
                    >
                      <AlertTriangle
                        size={16}
                        aria-hidden="true"
                        className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-400"
                      />
                      <span>{cleanWikiText(item)}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {motionFrames.length > 1 && (
              <ExerciseMotionGallery frames={motionFrames} nameVi={displayNameVi} />
            )}

            {videos.length > 0 && (
              <section
                aria-labelledby="exercise-videos"
                className="overflow-hidden rounded-[10px] border border-border bg-card p-5"
              >
                <h2 id="exercise-videos" className="mb-3.5 text-base font-bold tracking-tight text-foreground">
                  Video minh họa
                </h2>
                <div className="grid gap-3">
                  {videos.map(item => (
                    <ExerciseMedia key={item.url} item={item} />
                  ))}
                </div>
              </section>
            )}

            <ExerciseProfileDetails profile={exercise.profile} publicView />
          </div>

          {/* CỘT PHẢI (Sticky Sidebar trên Desktop, hiện ngay sau Lỗi thường gặp trên Mobile) */}
          <aside className="min-w-0 space-y-6 lg:col-span-4 lg:col-start-9 lg:row-span-2 lg:row-start-1 lg:sticky lg:top-24 lg:self-start">
            <section
              aria-label="Tổng quan kỹ thuật"
              className="overflow-hidden rounded-[10px] border border-border bg-card"
            >
              <h2 className="border-b border-border px-5 py-3.5 text-base font-bold tracking-tight text-foreground">
                Tổng quan kỹ thuật
              </h2>
              <dl className="divide-y divide-border text-sm">
                {techSpecs.map(([label, value]) => (
                  <div
                    key={label}
                    className="grid grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] items-baseline gap-3 px-5 py-3"
                  >
                    <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
                    <dd className="text-right font-semibold tabular-nums text-foreground">{value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          </aside>

          {/* CỘT TRÁI (Phần 2): Nhóm cơ tác động (Nằm dưới cùng trên Mobile, nằm gọn trong cột trái trên Desktop) */}
          {(primaryMuscleNames.length > 0 || secondaryMuscleNames.length > 0) && (
            <section className="min-w-0 overflow-hidden rounded-[10px] border border-border bg-card lg:col-span-8 lg:col-start-1">
              <div className="border-b border-border px-5 py-4">
                <h2 className="text-base font-bold tracking-tight text-foreground">Nhóm cơ tác động</h2>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  Phân bổ lực vào nhóm cơ chính và nhóm cơ phụ trợ trong động tác.
                </p>
              </div>

              <div className="divide-y divide-border/70 px-5 py-2">
                {primaryMuscleNames.map(name => (
                  <div
                    key={name}
                    className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_3.25rem] items-center gap-4 py-3 sm:grid-cols-[170px_minmax(0,1fr)_64px]"
                  >
                    <span className="flex min-w-0 items-center gap-2 text-sm font-semibold text-foreground">
                      <span className="h-2 w-2 shrink-0 rounded-full bg-[#fcc100]" />
                      <span className="truncate">{name}</span>
                    </span>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                      <div className="h-full w-full rounded-full bg-[#fcc100]" />
                    </div>
                    <span className="text-right font-mono text-xs font-semibold text-[#8a6500] dark:text-[#fcc100]">
                      Chính
                    </span>
                  </div>
                ))}

                {secondaryMuscleNames.map(name => (
                  <div
                    key={name}
                    className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_3.25rem] items-center gap-4 py-3 sm:grid-cols-[170px_minmax(0,1fr)_64px]"
                  >
                    <span className="flex min-w-0 items-center gap-2 text-sm font-medium text-muted-foreground">
                      <span className="h-2 w-2 shrink-0 rounded-full bg-muted-foreground/50" />
                      <span className="truncate">{name}</span>
                    </span>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                      <div className="h-full w-1/2 rounded-full bg-muted-foreground/45" />
                    </div>
                    <span className="text-right font-mono text-xs text-muted-foreground">
                      Phụ
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
      </div>
    </article>
  );
}
