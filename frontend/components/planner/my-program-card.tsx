import Link from 'next/link';
import { PlanCard } from './poster';
import { programDays, type WorkoutProgram } from './programs-api';
import { shortDate } from './schedule-utils';

/** Poster of one of the user's saved programs. */
export function MyProgramCard({ program }: { program: WorkoutProgram }) {
  const exercises = new Set(program.days.flatMap(d => d.exercises.map(e => e.exerciseId))).size;
  const badge = program.status === 'ARCHIVED' ? 'Đã lưu trữ' : program.schedule ? 'Đang tập' : undefined;
  const end = program.schedule?.endDate;
  return (
    <Link href={`/ke-hoach-tap/cua-toi/${program.id}`} aria-label={program.name} className="block no-underline hover:opacity-90 focus-visible:outline-2 focus-visible:outline-ring">
      <PlanCard title={program.name} caption={program.days.map(d => d.title).join(' · ') || 'Chưa có buổi tập'} badge={badge}
        days={programDays(program, new Map())}
        facts={[`${program.days.length} buổi/tuần`, `${exercises} bài tập`, `${program.durationWeeks} tuần`, ...(end ? [`đến ${shortDate(end)}`] : [])]} />
    </Link>
  );
}

/** Running programs first, then by name. */
export const byRunningThenName = (a: WorkoutProgram, b: WorkoutProgram) =>
  Number(Boolean(b.schedule)) - Number(Boolean(a.schedule)) || a.name.localeCompare(b.name, 'vi');
