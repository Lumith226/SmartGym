import type { ExerciseCard } from '../../app/catalog';
import { ProgramCard } from './program-card';
import { programDays, type WorkoutProgram } from './programs-api';
import { coverOf, shortDate } from './schedule-utils';

/** Card of one of the user's saved programs, the same card the library uses for templates. */
export function MyProgramCard({ program, byId }: { program: WorkoutProgram; byId: Map<string, ExerciseCard> }) {
  const exercises = new Set(program.days.flatMap(d => d.exercises.map(e => e.exerciseId))).size;
  const end = program.schedule?.endDate;
  return (
    <ProgramCard
      href={`/ke-hoach-tap/cua-toi/${program.id}`}
      title={program.name}
      subtitle={program.days.length ? program.days.map(d => d.title).join(' · ') : 'Chưa có buổi tập'}
      cover={coverOf(programDays(program, byId), byId)}
      badges={[program.status === 'ARCHIVED'
        ? { label: 'Đã lưu trữ', tone: 'muted' }
        : program.schedule
          ? { label: `Có lịch ${Math.min(program.schedule.scheduleIds.length,program.days.length)}/${program.days.length} buổi${end?' · đến '+shortDate(end):''}`, tone: 'success' }
          : { label: 'Chưa xếp lịch', tone: 'muted' }]}
      meta={`${program.days.length} buổi/tuần · ${program.durationWeeks} tuần · ${exercises} bài`}
      compact
    />
  );
}

/** Running programs first, then by name. */
export const byRunningThenName = (a: WorkoutProgram, b: WorkoutProgram) =>
  Number(Boolean(b.schedule)) - Number(Boolean(a.schedule)) || a.name.localeCompare(b.name, 'vi');
