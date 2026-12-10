import { CanActivate, Module, type Type } from '@nestjs/common';
import { Programs } from './programs.service.js';
import { createWorkoutProgramsControllers } from './programs.controller.js';

export function createWorkoutProgramsModule(programs: Programs, OwnerGuard: Type<CanActivate>) {
  const { ControllerPrograms } = createWorkoutProgramsControllers(programs, OwnerGuard);

  @Module({ controllers: [ControllerPrograms], providers: [OwnerGuard] })
  class WorkoutProgramsModule {}

  return WorkoutProgramsModule;
}
