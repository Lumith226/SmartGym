import { Module, type CanActivate, type DynamicModule, type Type } from '@nestjs/common';
import { HealthModule, loggerModule } from '@smartgym/common';
import type { Database } from './database.js';
import type { Plans } from './modules/plans/plans.service.js';
import type { Schedules } from './modules/scheduling/schedules.service.js';
import type { ScheduleChanges } from './modules/scheduling/schedule-changes.service.js';
import { createWorkoutPlansModule } from './modules/plans/plans.module.js';
import type { Programs } from './modules/programs/programs.service.js';
import { createWorkoutProgramsModule } from './modules/programs/programs.module.js';
import { createWorkoutSchedulingModule } from './modules/scheduling/scheduling.module.js';
import { Sessions } from './modules/sessions/sessions.service.js';
import { createWorkoutSessionsModule } from './modules/sessions/sessions.module.js';

@Module({})
export class WorkoutModule {
  static register(db: Database, plans: Plans, schedules: Schedules, changes: ScheduleChanges, programs: Programs, OwnerGuard: Type<CanActivate>, ProgressGuard: Type<CanActivate>, ProbeGuard: Type<CanActivate>): DynamicModule {
    return {
      module: WorkoutModule,
      imports: [
        createWorkoutPlansModule(plans, OwnerGuard),
        createWorkoutProgramsModule(programs, OwnerGuard),
        createWorkoutSchedulingModule(schedules, changes, OwnerGuard, ProgressGuard),
        createWorkoutSessionsModule(new Sessions(db), OwnerGuard),
        loggerModule({ service: 'workout' }),
        // Terminus readiness (T70): the database answers and the schema is at the expected migration.
        HealthModule.forRoot({ guards: [ProbeGuard], checks: { postgres: async () => {
          if (!(await db.query('SELECT 1 FROM workout_migrations WHERE version=8')).rows.length) throw new Error('Migration required');
        } } }),
      ],
    };
  }
}
