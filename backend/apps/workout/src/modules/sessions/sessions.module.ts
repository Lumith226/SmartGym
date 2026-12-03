import { CanActivate, Module, type Type } from '@nestjs/common';
import { Sessions } from './sessions.service.js';
import { createWorkoutSessionControllers } from './sessions.controller.js';
export function createWorkoutSessionsModule(sessions:Sessions,OwnerGuard:Type<CanActivate>){const {ControllerSessions}=createWorkoutSessionControllers(sessions,OwnerGuard);@Module({controllers:[ControllerSessions],providers:[OwnerGuard]})class WorkoutSessionsModule{}return WorkoutSessionsModule;}
