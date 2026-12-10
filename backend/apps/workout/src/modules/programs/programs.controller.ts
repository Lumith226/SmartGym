import { Body, CanActivate, Controller, Delete, Get, Headers, HttpCode, Param, Post, Put, Query, Req, Res, UseGuards, type Type } from '@nestjs/common';
import { type WorkoutRequest } from '../../auth.js';
import { reject, valid } from '../../contract.js';
import { id, match, type Response } from '../workout-http.js';
import { Programs, type ProgramApply, type ProgramInput } from './programs.service.js';

const text = (value: string) => !!value.trim() && !value.includes('\u0000');
function input(value: unknown): ProgramInput {
  if (!valid('WorkoutProgramInput', value)) reject(422, 'VALIDATION_ERROR');
  const body = value as ProgramInput;
  if (!text(body.name) || body.days.some(day => !text(day.title)) || new Set(body.days.map(day => day.weekday)).size !== body.days.length) reject(422, 'VALIDATION_ERROR');
  return { ...body, name: body.name.trim(), days: [...body.days].sort((a, b) => a.weekday - b.weekday).map(day => ({ ...day, title: day.title.trim() })) };
}

export function createWorkoutProgramsControllers(programs: Programs, OwnerGuard: Type<CanActivate>) {
  const etag = (res: Response, version: number) => res.setHeader('ETag', '"v' + version + '"');

  @Controller('api/v1/workout-programs')
  @UseGuards(OwnerGuard)
  class ControllerPrograms {
    @Get() list(@Req() req: WorkoutRequest, @Query() query: Record<string, unknown>) { return programs.list(req.actor!, query); }
    @Get(':id') async get(@Req() req: WorkoutRequest, @Param('id') value: string, @Res({ passthrough: true }) res: Response) {
      const result = await programs.get(req.actor!, id(value)); etag(res, result.version); return result;
    }
    @Post()
    @HttpCode(201)
    async create(@Req() req: WorkoutRequest, @Headers('idempotency-key') key: unknown, @Body() value: unknown, @Res({ passthrough: true }) res: Response) {
      if (typeof key !== 'string' || !/^[A-Za-z0-9._-]{16,128}$/.test(key)) reject(400, 'INVALID_IDEMPOTENCY_KEY');
      const result = await programs.create(req.actor!, key, input(value));
      etag(res, result.version); res.setHeader('Location', '/api/v1/workout-programs/' + result.id);
      return result;
    }
    @Put(':id') async replace(@Req() req: WorkoutRequest, @Param('id') value: string, @Headers('if-match') tag: unknown,
      @Body() body: unknown, @Res({ passthrough: true }) res: Response) {
      const result = await programs.replace(req.actor!, id(value), match(tag), input(body)); etag(res, result.version); return result;
    }
    @Delete(':id')
    @HttpCode(204)
    archive(@Req() req: WorkoutRequest, @Param('id') value: string, @Headers('if-match') tag: unknown) {
      return programs.archive(req.actor!, id(value), match(tag));
    }
    @Post(':id/apply')
    @HttpCode(200)
    async apply(@Req() req: WorkoutRequest, @Param('id') value: string, @Body() body: unknown, @Res({ passthrough: true }) res: Response) {
      if (!valid('WorkoutProgramApply', body)) reject(422, 'VALIDATION_ERROR');
      const result = await programs.apply(req.actor!, id(value), body as ProgramApply); etag(res, result.version); return result;
    }
    @Post(':id/restore')
    @HttpCode(200)
    async restore(@Req() req: WorkoutRequest, @Param('id') value: string, @Headers('if-match') tag: unknown, @Res({ passthrough: true }) res: Response) {
      const result = await programs.restore(req.actor!, id(value), match(tag)); etag(res, result.version); return result;
    }
    @Post(':id/unapply')
    @HttpCode(200)
    async unapply(@Req() req: WorkoutRequest, @Param('id') value: string, @Res({ passthrough: true }) res: Response) {
      const result = await programs.unapply(req.actor!, id(value)); etag(res, result.version); return result;
    }
  }

  return { ControllerPrograms };
}
