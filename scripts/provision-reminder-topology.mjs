import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readFile} from 'node:fs/promises';
const require=createRequire(new URL('../backend/apps/notification/package.json',import.meta.url));
const {connect}=require('amqplib');
export async function provisionReminderTopology(url,caFile){
  const connection=await connect(url,{timeout:5000,...(caFile?{ca:await readFile(caFile)}:{})});connection.on('error',()=>{});
  try{
    const channel=await connection.createChannel();channel.on('error',()=>{});
    await channel.assertExchange('smartgym.events.v1','topic',{durable:true});
    await channel.assertExchange('smartgym.workout.dlx.v1','direct',{durable:true});
    await channel.assertQueue('smartgym.notification.workout.dlq.v1',{durable:true,arguments:{'x-queue-type':'quorum'}});
    await channel.bindQueue('smartgym.notification.workout.dlq.v1','smartgym.workout.dlx.v1','rejected');
    await channel.assertQueue('smartgym.notification.workout.v1',{durable:true,arguments:{'x-queue-type':'quorum','x-dead-letter-exchange':'smartgym.workout.dlx.v1','x-dead-letter-routing-key':'rejected'}});
    await channel.bindQueue('smartgym.notification.workout.v1','smartgym.events.v1','workout.occurrence.changed.v1');
    await channel.bindQueue('smartgym.notification.workout.v1','smartgym.events.v1','workout.session.changed.v1');
    // T73: delay queue and the exchange that sends delayed messages back to the work queue.
    await channel.assertExchange('smartgym.workout.retry.v1','topic',{durable:true});
    await channel.assertExchange('smartgym.workout.requeue.v1','topic',{durable:true});
    await channel.assertQueue('smartgym.notification.workout.retry.v1',{durable:true,arguments:{'x-queue-type':'quorum','x-message-ttl':Number(process.env.SMARTGYM_RETRY_DELAY_MS??30000),'x-dead-letter-exchange':'smartgym.workout.requeue.v1'}});
    await channel.bindQueue('smartgym.notification.workout.retry.v1','smartgym.workout.retry.v1','#');
    await channel.bindQueue('smartgym.notification.workout.v1','smartgym.workout.requeue.v1','workout.occurrence.changed.v1');
    await channel.bindQueue('smartgym.notification.workout.v1','smartgym.workout.requeue.v1','workout.session.changed.v1');
  }finally{await connection.close();}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const url=process.env.AMQP_ADMIN_URL;if(!url)throw new Error('AMQP_ADMIN_URL required for provisioning');
  const {brokerUrl}=await import('../backend/apps/notification/dist/broker.js');
  await provisionReminderTopology(brokerUrl(url,process.env.NOTIFICATION_ALLOW_LOOPBACK_PLAINTEXT==='true'),process.env.AMQP_CA_FILE);
  console.log('Durable reminder topology provisioned');
}
