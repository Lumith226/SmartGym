import { Body, CanActivate, Controller, Get, Headers, Param, Patch, Post, Req, Res, UseGuards, type Type } from '@nestjs/common';
import type { WorkoutRequest } from '../../auth.js';
import { reject, uuid } from '../../contract.js';
import { Sessions } from './sessions.service.js';
import type { Response } from '../workout-http.js';
function id(value:string){if(!uuid.test(value))reject(400,'BAD_REQUEST');return value;}
function match(value:unknown){if(typeof value!=='string'||!/^"v[1-9][0-9]{0,9}"$/.test(value))reject(428,'PRECONDITION_REQUIRED');return Number(value.slice(2,-1));}
export function createWorkoutSessionControllers(sessions:Sessions,OwnerGuard:Type<CanActivate>){
  @Controller('api/v1/workout-sessions') @UseGuards(OwnerGuard)
  class ControllerSessions{
    @Get(':id') async get(@Req()req:WorkoutRequest,@Param('id')value:string,@Res({passthrough:true})res:Response){const result=await sessions.get(req.actor!,id(value));res.setHeader('ETag','\"v'+result.version+'\"');return result;}
    @Post() async start(@Req()req:WorkoutRequest,@Headers('idempotency-key')key:unknown,@Body()body:unknown,@Res({passthrough:true})res:Response){if(typeof key!=='string'||!/^[A-Za-z0-9._-]{16,128}$/.test(key))reject(400,'INVALID_IDEMPOTENCY_KEY');if(!body||typeof body!=='object'||typeof (body as {occurrenceId?:unknown}).occurrenceId!=='string')reject(422,'VALIDATION_ERROR');const result=await sessions.start(req.actor!,key,id((body as {occurrenceId:string}).occurrenceId));res.setHeader('ETag','"v'+result.version+'"');res.setHeader('Location','/api/v1/workout-sessions/'+result.id);return result;}
    @Patch(':id') async update(@Req()req:WorkoutRequest,@Param('id')value:string,@Headers('if-match')etag:unknown,@Body()body:unknown,@Res({passthrough:true})res:Response){if(!body||typeof body!=='object'||typeof (body as {status?:unknown}).status!=='string')reject(422,'VALIDATION_ERROR');const result=await sessions.update(req.actor!,id(value),match(etag),(body as {status:'STARTED'|'PAUSED'|'COMPLETED'|'PARTIALLY_COMPLETED'|'ABANDONED'}).status,(body as {observation?:unknown}).observation);res.setHeader('ETag','"v'+result.version+'"');return result;}
    @Post(':id/complete') async complete(@Req()req:WorkoutRequest,@Param('id')value:string,@Headers('if-match')etag:unknown,@Body()body:unknown,@Res({passthrough:true})res:Response){const result=await sessions.update(req.actor!,id(value),match(etag),'COMPLETED',body);res.setHeader('ETag','"v'+result.version+'"');return result;}
    @Post(':id/abandon') async abandon(@Req()req:WorkoutRequest,@Param('id')value:string,@Headers('if-match')etag:unknown,@Res({passthrough:true})res:Response){const result=await sessions.update(req.actor!,id(value),match(etag),'ABANDONED');res.setHeader('ETag','"v'+result.version+'"');return result;}
  }
  return {ControllerSessions};
}
