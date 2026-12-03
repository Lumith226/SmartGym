import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { ArrowLeft, Camera, MessageSquare, Plus } from 'lucide-react';
import { catalog, readExercise, type TaxonomyItem } from '../../catalog';
import { allowedMedia, publicMetadata } from '../../catalog-public';
import { ExerciseMedia } from '../../exercise-media';
import { ExerciseProfileDetails } from '../../exercise-profile-details';
import { readExercisePoseLinks } from '../../exercise-pose';
import { Button } from '../../../components/ui/button';
import {
  cleanWikiText, ExerciseDifficultyBars, ExerciseMuscleDiagram, exerciseActiveRegions,
  WORKOUT_TYPE_LABELS, FOCUS_AREA_LABELS,
} from '../../../components/exercise-visuals';
import { WorkoutSetTracker } from '../../../components/workout-set-tracker';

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

const panel = 'space-y-4 rounded-[4px] border border-border bg-card p-5 sm:p-6';

async function taxonomy(path: string): Promise<TaxonomyItem[]> {
  return catalog(path).then(data => data.items).catch(() => []);
}

function ExerciseTaxonomy({ title, ids, items, filter }: {
  title: string;
  ids: string[];
  items: TaxonomyItem[];
  filter: 'muscleGroupId' | 'equipmentId';
}) {
  const labels = ids.flatMap(id => items.filter(item => item.id === id));
  if (!labels.length) return null;
  return <div className="space-y-2">
    <h3 className="text-sm font-medium text-muted-foreground">{title}</h3>
    <ul className="flex flex-wrap gap-2">
      {labels.map(item => <li key={item.id}>
        <Link href={'/bai-tap?' + new URLSearchParams({ [filter]: item.id })}
          className="inline-block rounded-md border border-border bg-background px-2.5 py-1 text-sm hover:border-primary hover:text-primary">
          {item.labelVi}
        </Link>
      </li>)}
    </ul>
  </div>;
}

export default async function ExercisePage({ params }: Props) {
  const { slug } = await params;
  const result = await readExercise(slug);
  if (result.type === 'missing') notFound();
  if (result.type === 'alias') permanentRedirect('/bai-tap/' + result.slug);
  const { exercise } = result;
  const [groups, equipment, poseLinks] = await Promise.all([
    taxonomy('/api/v1/muscle-groups'), taxonomy('/api/v1/equipment'), readExercisePoseLinks(),
  ]);
  const poseId = Object.hasOwn(poseLinks, exercise.id) ? poseLinks[exercise.id] : undefined;
  const media = allowedMedia(exercise.media);
  const imageOrder = { main: 0, start: 0, peak: 1 };
  const images = media.filter(item => item.kind === 'IMAGE')
    .sort((a, b) => (a.role ? imageOrder[a.role] : 2) - (b.role ? imageOrder[b.role] : 2));
  const videos = media.filter(item => item.kind === 'VIDEO');
  const { workoutType, focusArea, difficulty, levelSets, restSeconds } = exercise;
  const activeRegions = exerciseActiveRegions(exercise);

  const primaryMuscleNames = exercise.primaryMuscleIds
    .map(id => groups.find(g => g.id === id)?.labelVi)
    .filter(Boolean);
  const equipmentNames = exercise.equipmentIds
    .map(id => equipment.find(e => e.id === id)?.labelVi)
    .filter(Boolean);

  return (
    <article className="w-full pb-20">
      {/* ─── BAND 1: BOOSTCAMP FULL-BLEED #1A1A1A TOP HERO BAND (step_26.png) ─── */}
      <div className="w-full border-b border-border bg-card/80 dark:bg-[#1a1a1a]">
        <div className="mx-auto max-w-[1240px] px-4 pt-7 pb-10 sm:px-6 lg:px-10">
          {/* Breadcrumb */}
          <nav aria-label="Đường dẫn điều hướng" className="mb-7 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <Link href="/bai-tap" className="inline-flex items-center gap-1.5 text-muted-foreground no-underline hover:text-foreground">
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              <span>Thư viện bài tập</span>
            </Link>
            {primaryMuscleNames[0] && (
              <>
                <span>›</span>
                <Link
                  href={'/bai-tap?muscleGroupId=' + encodeURIComponent(exercise.primaryMuscleIds[0])}
                  className="text-muted-foreground no-underline hover:text-foreground"
                >
                  {primaryMuscleNames[0]}
                </Link>
              </>
            )}
            <span>›</span>
            <span className="font-medium text-foreground">{exercise.nameVi}</span>
          </nav>

          {/* 2-Column Hero */}
          <header className="grid gap-7 md:grid-cols-[210px_minmax(0,1fr)] md:items-center lg:gap-10">
            {images[0] ? (
              <div className="aspect-square w-full max-w-[210px] overflow-hidden rounded-[8px] border border-border bg-muted/60 shadow-lg">
                <img
                  src={images[0].url}
                  alt={exercise.nameVi}
                  className="h-full w-full object-cover"
                />
              </div>
            ) : (
              <div className="flex aspect-square w-full max-w-[210px] items-center justify-center rounded-[8px] border border-border bg-muted/60 font-mono text-xs text-muted-foreground">
                SMARTGYM
              </div>
            )}

            <div className="min-w-0 space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                {workoutType && (
                  <Link
                    href={'/bai-tap?workoutType=' + workoutType}
                    className="rounded-[4px] bg-[#fcc100]/15 px-2.5 py-0.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#856000] no-underline dark:text-[#fcc100]"
                  >
                    {WORKOUT_TYPE_LABELS[workoutType]}
                  </Link>
                )}
                {poseId && (
                  <span className="rounded-[4px] bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    AI POSE
                  </span>
                )}
                {difficulty && (
                  <span className="inline-flex items-center gap-2 font-mono text-xs text-muted-foreground">
                    Độ khó {difficulty}/5 <ExerciseDifficultyBars level={difficulty} />
                  </span>
                )}
              </div>

              <div>
                <h1 className="text-3xl font-bold text-foreground sm:text-4xl">
                  {exercise.nameVi}
                </h1>
                {exercise.nameEn && (
                  <p lang="en" className="mt-1 text-sm text-muted-foreground">
                    {exercise.nameEn}
                  </p>
                )}
              </div>

              <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground sm:text-base">
                {cleanWikiText(exercise.summary)}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                {poseId && (
                  <Button asChild className="h-10 bg-[#fcc100] px-5 text-sm font-semibold text-black hover:bg-[#ffd429]">
                    <Link href={'/app/tap-ai?exercise=' + encodeURIComponent(poseId)}>
                      <Camera className="size-4" aria-hidden="true" />
                      <span>Tập AI Pose ngay</span>
                    </Link>
                  </Button>
                )}
                <Button
                  asChild
                  variant={poseId ? 'outline' : 'default'}
                  className={
                    poseId
                      ? 'h-10 px-4 text-sm font-semibold'
                      : 'h-10 bg-[#fcc100] px-5 text-sm font-semibold text-black hover:bg-[#ffd429]'
                  }
                >
                  <Link href={'/ke-hoach-tap?add=' + encodeURIComponent(exercise.id)}>
                    <Plus className="size-4" aria-hidden="true" />
                    <span>Thêm vào kế hoạch tập</span>
                  </Link>
                </Button>
                <Button asChild variant="outline" className="h-10 px-4 text-sm">
                  <Link
                    href={
                      '/hoi-dap?' +
                      new URLSearchParams({
                        prompt: `Hướng dẫn chi tiết kỹ thuật chuẩn, nhịp thở và 3 lỗi sai thường gặp nhất khi tập bài "${exercise.nameVi}"${primaryMuscleNames.length ? ` (nhóm cơ chính: ${primaryMuscleNames.join(', ')})` : ''}. Nếu thấy đau khớp thì nên điều chỉnh thế nào?`,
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
        </div>
      </div>

      {/* ─── BAND 2: BOOSTCAMP #111111 BODY CONTAINER ─── */}
      <div className="mx-auto max-w-[1240px] space-y-10 px-4 pt-10 sm:px-6 lg:px-10">
        {/* 3×2 Hairline Overview Grid */}
        <section aria-label="Thông số bài tập" className="space-y-3">
          <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Tổng quan kỹ thuật
          </h2>
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[4px] border border-border bg-border sm:grid-cols-3">
            {[
              ['LOẠI HÌNH', workoutType ? WORKOUT_TYPE_LABELS[workoutType] : 'Tổng hợp'],
              ['VÙNG TÁC ĐỘNG', focusArea ? FOCUS_AREA_LABELS[focusArea] : 'Đa nhóm cơ'],
              ['ĐỘ KHÓ', difficulty ? `Cấp ${difficulty} / 5` : 'Tiêu chuẩn'],
              ['NHÓM CƠ CHÍNH', primaryMuscleNames.join(', ') || 'Toàn thân'],
              ['DỤNG CỤ', equipmentNames.join(', ') || 'Không cần dụng cụ'],
              ['NGHỈ GIỮA HIỆP', restSeconds !== undefined ? (restSeconds === 0 ? 'Không nghỉ' : `${restSeconds} giây`) : '60–90 giây'],
            ].map(([k, v]) => (
              <div key={k} className="bg-card px-5 py-4">
                <span className="block font-mono text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  {k}
                </span>
                <span className="mt-1 block text-sm font-semibold text-foreground">{v}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Full-Width Muscle Split Bars (Boostcamp step_30.png) */}
        {(primaryMuscleNames.length > 0 || exercise.secondaryMuscleIds.length > 0) && (
          <section className="grid gap-6 border-y border-border py-8 md:grid-cols-[260px_minmax(0,1fr)]">
            <div>
              <h2 className="text-lg font-bold text-foreground">Nhóm cơ tác động</h2>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Phân bổ lực vào nhóm cơ chính và nhóm cơ phụ trợ trong động tác.
              </p>
            </div>

            <div className="divide-y divide-border/70">
              {primaryMuscleNames.map(name => (
                <div key={name} className="grid grid-cols-[150px_1fr_56px] items-center gap-4 py-3 first:pt-0">
                  <span className="flex items-center gap-2 text-sm font-medium text-foreground">
                    <span className="h-2 w-2 shrink-0 rounded-full bg-[#f97316]" />
                    <span className="truncate">{name}</span>
                  </span>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div className="h-full w-full rounded-full bg-[#f97316]" />
                  </div>
                  <span className="text-right font-mono text-xs text-muted-foreground">Chính</span>
                </div>
              ))}
              {exercise.secondaryMuscleIds
                .map(id => groups.find(g => g.id === id)?.labelVi)
                .filter(Boolean)
                .map(name => (
                  <div key={name} className="grid grid-cols-[150px_1fr_56px] items-center gap-4 py-3">
                    <span className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                      <span className="h-2 w-2 shrink-0 rounded-full bg-[#fcc100]" />
                      <span className="truncate">{name}</span>
                    </span>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                      <div className="h-full w-1/2 rounded-full bg-[#fcc100]" />
                    </div>
                    <span className="text-right font-mono text-xs text-muted-foreground">Phụ</span>
                  </div>
                ))}
            </div>
          </section>
        )}

        {/* Instructions + Media + Set Tracker */}
        <div className={levelSets ? 'grid items-start gap-10 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]' : 'space-y-8'}>
          <div className="min-w-0 space-y-8">
            <section className="space-y-3">
              <h2 className="text-lg font-bold text-foreground">Cách thực hiện</h2>
              <ol className="list-decimal space-y-3 pl-6 text-sm leading-relaxed text-foreground/90 marker:font-mono marker:font-bold marker:text-[#f97316]">
                {exercise.instructions.map((step, index) => (
                  <li key={index} className="pl-1">{cleanWikiText(step)}</li>
                ))}
              </ol>
            </section>

            {!!exercise.commonMistakes?.length && (
              <section className="space-y-3 border-t border-border pt-6">
                <h2 className="text-lg font-bold text-foreground">Lỗi thường gặp</h2>
                <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted-foreground">
                  {exercise.commonMistakes.map((item, index) => (
                    <li key={index}>{cleanWikiText(item)}</li>
                  ))}
                </ul>
              </section>
            )}

            {images.length > 0 && (
              <section aria-labelledby="exercise-images" className="space-y-3 border-t border-border pt-6">
                <h2 id="exercise-images" className="text-lg font-bold text-foreground">Minh họa động tác</h2>
                <div className="grid max-w-xl grid-cols-2 gap-4 sm:grid-cols-3">
                  {images.map(item => (
                    <div key={item.url} className="aspect-square overflow-hidden rounded-[6px] border border-border bg-muted/50">
                      <img src={item.url} alt={item.altText || exercise.nameVi} className="h-full w-full object-cover" />
                    </div>
                  ))}
                </div>
              </section>
            )}

            {videos.length > 0 && (
              <section aria-labelledby="exercise-videos" className="space-y-3 border-t border-border pt-6">
                <h2 id="exercise-videos" className="text-lg font-bold text-foreground">Video minh họa</h2>
                <div className="grid max-w-xl gap-3">{videos.map(item => <ExerciseMedia key={item.url} item={item} />)}</div>
              </section>
            )}

            <ExerciseProfileDetails profile={exercise.profile} publicView />
          </div>

          {levelSets && (
            <aside>
              <section className={panel}>
                <WorkoutSetTracker levelSets={levelSets} restSeconds={restSeconds} />
              </section>
            </aside>
          )}
        </div>
      </div>
    </article>
  );
}
