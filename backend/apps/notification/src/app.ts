import 'reflect-metadata';
import { CanActivate, Catch, ExceptionFilter, ExecutionContext, HttpException, type ArgumentsHost } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Logger, purgeRows, userPurgeMiddleware, withServiceLogging } from '@smartgym/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { randomUUID } from 'node:crypto';
import { Database } from './database.js';
import { NotificationConfig } from './config.js';
import { authenticate, type NotificationRequest } from './auth.js';
import { reject } from './contracts.js';
import { Notifications } from './modules/inbox/notifications.service.js';
import { NotificationModule } from './app.module.js';

// Account-deletion saga (T72): reminder jobs with their attempts, the inbox, preferences and projections.
const REMINDER_JOBS="SELECT id FROM delivery_jobs WHERE owner_user_id = $1 AND purpose='WORKOUT_REMINDER'";
const PURGE=[
  {label:'delivery_attempts',sql:`DELETE FROM delivery_attempts WHERE delivery_job_id IN (${REMINDER_JOBS})`},
  {label:'delivery_resolutions',sql:`DELETE FROM delivery_resolutions WHERE delivery_job_id IN (${REMINDER_JOBS})`},
  {label:'delivery_jobs',sql:"DELETE FROM delivery_jobs WHERE owner_user_id = $1 AND purpose='WORKOUT_REMINDER'"},
  {label:'notifications',sql:'DELETE FROM notifications WHERE user_id = $1'},
  {label:'notification_preferences',sql:'DELETE FROM notification_preferences WHERE user_id = $1'},
  {label:'occurrence_projection',sql:'DELETE FROM occurrence_projection WHERE owner_user_id = $1'},
  {label:'occurrence_completions',sql:'DELETE FROM occurrence_completions WHERE owner_user_id = $1'},
];
type Response={status(code:number):Response;json(value:unknown):void;setHeader(name:string,value:string):void};
@Catch() class Problems implements ExceptionFilter{
  catch(error:unknown,host:ArgumentsHost){const res=host.switchToHttp().getResponse<Response>();
    const malformed=error&&typeof error==='object'&&'type' in error&&['entity.parse.failed','entity.too.large'].includes(String(error.type));
    const status=error instanceof HttpException?error.getStatus():malformed?400:503,payload=error instanceof HttpException?error.getResponse():undefined;
    const code=payload&&typeof payload==='object'&&'code' in payload?payload.code:status>=500?'NOTIFICATION_UNAVAILABLE':'BAD_REQUEST';
    res.status(status).json({type:'about:blank',title:'Chưa thể xử lý thông báo',status,code,requestId:randomUUID()});
  }
}

export async function createApp(db:Database,config:Pick<NotificationConfig,'tls'|'verifier'|'auth'>,consumerReady:()=>boolean,now=()=>new Date()){
  const notifications=new Notifications(db,now);
  class OwnerGuard implements CanActivate{async canActivate(c:ExecutionContext){if(!config.auth)reject(503,'NOTIFICATION_API_DISABLED');const req=c.switchToHttp().getRequest<NotificationRequest>();req.actor=await authenticate(req,config.auth);return true;}}

  const appModule = NotificationModule.register(db, config, consumerReady, notifications, OwnerGuard);

  const httpsOptions={...config.tls,requestCert:true,rejectUnauthorized:true,minVersion:'TLSv1.2' as const};
  const app = await NestFactory.create<NestExpressApplication>(withServiceLogging(appModule, 'notification'), { bufferLogs: true, bodyParser:false,httpsOptions});
  app.useLogger(app.get(Logger));
  app.use((_req:unknown,res:Response,next:()=>void)=>{res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');next();});
  app.use(userPurgeMiddleware('notification',config.verifier,userId=>purgeRows(action=>db.transaction(action),PURGE,userId)));
  app.useBodyParser('json',{limit:'64kb'});app.useGlobalFilters(new Problems());return app;
}
