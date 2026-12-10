import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { Camera, MessageSquare } from 'lucide-react';
import { catalog, readExercise, type TaxonomyItem } from '../../catalog';
import { allowedMedia, publicMetadata } from '../../catalog-public';
import { ExerciseMedia } from '../../exercise-media';
import { ExerciseProfileDetails } from '../../exercise-profile-details';
import { readExercisePoseLinks } from '../../exercise-pose';
import { Button } from '../../../components/ui/button';
import {
  cleanWikiText,
  WORKOUT_TYPE_LABELS,
  FOCUS_AREA_LABELS,
} from '../../../components/exercise-visuals';
import { QuickWorkoutButton } from './quick-workout-button';
import { ExerciseLoop, type MotionFrame } from './exercise-motion-player';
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

  const H = 'mb-3 border-b-2 border-foreground pb-1 text-2xl font-bold text-foreground';

  return (
    <article className="w-full space-y-8 p-2.5 pb-16">
      <nav aria-label="Đường dẫn điều hướng" className="text-xs text-muted-foreground">
        <Link href="/bai-tap" className="text-muted-foreground no-underline hover:text-foreground">Thư viện bài tập</Link> <span aria-hidden="true">›</span> {displayNameVi}
      </nav>

      <header className="bg-muted px-3 pt-8 pb-3 text-center">
        <h1 className="font-display text-5xl leading-[1.12] font-extrabold text-balance text-foreground sm:text-7xl">{displayNameVi}</h1>
        <p className="mt-2 font-display text-xl text-muted-foreground uppercase">SmartGym · Bài tập{showSubtitleEn && <> · <span lang="en">{rawEn}</span></>}</p>
        <dl className="mt-6 flex flex-wrap gap-2">
          {techSpecs.map(([label, value]) => (
            <div key={label} className="flex flex-1 basis-40 flex-col justify-center border border-border px-2 py-3"><dt className="font-display text-sm text-muted-foreground uppercase">{label}</dt><dd className="font-display text-xl leading-tight">{value}</dd></div>
          ))}
        </dl>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <div>
        {motionFrames.length > 1 ? <ExerciseLoop frames={motionFrames} nameVi={displayNameVi} />
          : motionFrames[0] && <img src={motionFrames[0].url} alt={motionFrames[0].altText} className="aspect-square w-full bg-white object-contain" />}
        </div>
        <div className="space-y-6 px-1">
          <div>
        <p className="text-lg leading-relaxed">{cleanWikiText(exercise.summary)}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {poseId && (
            <Button asChild className="h-11 bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary/85">
              <Link href={'/app/tap-ai?exercise=' + encodeURIComponent(poseId)}><Camera className="size-4" aria-hidden="true" /><span>Tập trong Phòng tập AI</span></Link>
            </Button>
          )}
          <QuickWorkoutButton exerciseId={exercise.id} slug={exercise.slug} nameVi={displayNameVi} defaultSets={levelSets?.[0] ?? 3} restSeconds={restSeconds ?? 60} poseId={poseId} primary={!poseId} />
          <Button asChild variant="outline" className="h-11 px-4 text-sm">
            <Link href={'/hoi-dap?' + new URLSearchParams({ prompt: `Hướng dẫn chi tiết kỹ thuật chuẩn, nhịp thở và 3 lỗi sai thường gặp nhất khi tập bài "${displayNameVi}"${primaryMuscleNames.length ? ` (nhóm cơ chính: ${primaryMuscleNames.join(', ')})` : ''}. Nếu thấy đau khớp thì nên điều chỉnh thế nào?` }).toString()}>
              <MessageSquare className="size-4" aria-hidden="true" /><span>Hỏi AI Coach</span>
            </Link>
          </Button>
        </div>
          </div>
      {exercise.instructions.length > 0 && (
        <section>
          <h2 className={H}>Cách thực hiện</h2>
          <ol className="list-decimal space-y-2 pl-6 leading-relaxed marker:font-bold marker:text-primary-ink">
            {exercise.instructions.map((step, index) => <li key={index}>{cleanWikiText(step)}</li>)}
          </ol>
        </section>
      )}
        </div>
      </div>

      {!!exercise.commonMistakes?.length && (
        <section>
          <h2 className={H}>Lỗi thường gặp</h2>
          <ul className="list-disc space-y-2 pl-6 leading-relaxed marker:text-primary-ink">
            {exercise.commonMistakes.map((item, index) => <li key={index}>{cleanWikiText(item)}</li>)}
          </ul>
        </section>
      )}

      {(primaryMuscleNames.length > 0 || secondaryMuscleNames.length > 0) && (
        <section>
          <h2 className={H}>Nhóm cơ tác động</h2>
          <p><b>Chính:</b> {primaryMuscleNames.join(', ') || '—'}</p>
          {secondaryMuscleNames.length > 0 && <p><b>Phụ:</b> {secondaryMuscleNames.join(', ')}</p>}
        </section>
      )}

      {videos.length > 0 && (
        <section aria-labelledby="exercise-videos">
          <h2 id="exercise-videos" className={H}>Video minh họa</h2>
          <div className="grid gap-3">{videos.map(item => <ExerciseMedia key={item.url} item={item} />)}</div>
        </section>
      )}

      <ExerciseProfileDetails profile={exercise.profile} publicView />
    </article>
  );
}
