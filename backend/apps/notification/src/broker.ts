import { ROOT_CONTEXT, context, propagation, trace, SpanKind } from '@opentelemetry/api';
import { connect,ChannelModel,ConfirmChannel,type ConsumeMessage } from 'amqplib';
import { readFile } from 'node:fs/promises';
import { InvalidEvent } from './contracts.js';
export function brokerUrl(value:string,allowLocal=false){
  const url=new URL(value);
  if(url.protocol!=='amqps:'&&!(allowLocal&&process.env.NODE_ENV!=='production'&&url.protocol==='amqp:'&&['127.0.0.1','localhost','[::1]'].includes(url.hostname)))throw new Error('Broker TLS required');
  return value;
}
/**
 * Retry and dead-letter (T73). A message that fails for a transient reason is republished to
 * `smartgym.<kind>.retry.v1`; its queue holds it for the TTL, then dead-letters it through
 * `smartgym.<kind>.requeue.v1` back to the work queue with the same routing key. After
 * MAX_ATTEMPTS, or at once for an invalid message, it is rejected into the DLQ, where
 * `scripts/dlq.mjs` can list and replay it.
 */
export const MAX_ATTEMPTS=Number(process.env.NOTIFICATION_MAX_ATTEMPTS??5);
export const ATTEMPTS_HEADER='x-smartgym-attempts';
export class EmailConsumer {
  private connection?:ChannelModel;private channel?:ConfirmChannel;private closing=false;
  ready=false;
  constructor(private readonly inbox:{accept(buffer:Buffer):Promise<void>},private readonly queue='smartgym.notification.email.v1',private readonly producer='identity',private readonly routingKeys:string|string[]='identity.email-action.requested.v1',private readonly retryExchange='smartgym.email.retry.v1'){}
  /** Sends the message to the delay queue; false when it already used every attempt. */
  private async retry(channel:ConfirmChannel,message:ConsumeMessage):Promise<boolean>{
    const attempts=Number(message.properties.headers?.[ATTEMPTS_HEADER]??0)+1;
    if(!Number.isInteger(attempts)||attempts>=MAX_ATTEMPTS)return false;
    const {headers,...properties}=message.properties;
    await new Promise<void>((resolve,reject)=>channel.publish(this.retryExchange,message.fields.routingKey,message.content,
      {...properties,persistent:true,headers:{...headers,[ATTEMPTS_HEADER]:attempts}},error=>error?reject(error):resolve()));
    return true;
  }
  async start(url:string,allowLocal=false,caFile?:string){
    this.closing=false;
    const connection=await connect(brokerUrl(url,allowLocal),{timeout:5000,...(caFile?{ca:await readFile(caFile)}:{})});
    this.connection=connection;connection.on('error',()=>{});connection.on('close',()=>{if(this.connection===connection)this.ready=false;});
    try{
      const channel=await connection.createConfirmChannel();this.channel=channel;channel.on('error',()=>{});channel.on('close',()=>{if(this.connection===connection)this.ready=false;});
      await channel.checkQueue(this.queue);await channel.prefetch(8);
      await channel.consume(this.queue,message=>{
        if(!message){if(this.connection===connection){this.ready=false;void this.close();}return;}
        void(async()=>{
          try{
            if(message.content.length>16384)throw new InvalidEvent('Oversized broker message');
            const event=JSON.parse(message.content.toString('utf8'));
            if(!event||message.properties.appId!==this.producer||message.properties.messageId!==event.id||![this.routingKeys].flat().includes(message.fields.routingKey)||message.properties.contentType!=='application/json')throw new InvalidEvent('Broker envelope mismatch');
            const parent = propagation.extract(ROOT_CONTEXT, message.properties.headers ?? {});
            await trace.getTracer('smartgym.notification').startActiveSpan(
              'notification consume', { kind: SpanKind.CONSUMER }, parent,
              async span => {
                try { await this.inbox.accept(message.content); channel.ack(message); }
                finally { span.end(); }
              },
            );
          }catch(error){
            if(error instanceof InvalidEvent||error instanceof SyntaxError){try{channel.nack(message,false,false);}catch{}return;}
            // Transient failure: delay and retry, or dead-letter once the attempts are used up.
            try{if(await this.retry(channel,message))channel.ack(message);else channel.nack(message,false,false);}
            catch{if(this.connection===connection){this.ready=false;await this.close();}}
          }
        })().catch(()=>{if(this.connection===connection){this.ready=false;void this.close();}});
      },{noAck:false});this.ready=true;
    }catch(error){await this.close();throw error;}
  }
  async close(){if(this.closing)return;this.closing=true;this.ready=false;await this.connection?.close().catch(()=>{});this.connection=undefined;this.channel=undefined;}
}
export class WorkoutConsumer extends EmailConsumer{
  constructor(inbox:{accept(buffer:Buffer):Promise<void>}){super(inbox,'smartgym.notification.workout.v1','workout',['workout.occurrence.changed.v1','workout.session.changed.v1'],'smartgym.workout.retry.v1');}
}
