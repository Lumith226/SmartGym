import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {startPostgres} from '../helpers/postgres.mjs';
import {connectDatabase} from '../../backend/apps/notification/dist/database.js';
import {migrate} from '../../backend/apps/notification/dist/migrate.js';
import {ReminderInbox,ReminderPreferences} from '../../backend/apps/notification/dist/modules/inbox/reminders.js';

// T87: a workout that was already done in a session gets no "upcoming workout" reminder.
test('T87 completed session cancels its occurrence reminders on real PostgreSQL',{timeout:120000},async t=>{
  const pg=await startPostgres(),db=connectDatabase(pg.connectionString);
  t.after(async()=>{await db.close();await pg.stop();});
  await migrate(db);await migrate(db);
  const time=new Date('2026-12-04T03:00:00Z'),now=()=>new Date(time);
  const inbox=new ReminderInbox(db,now),accept=e=>inbox.accept(Buffer.from(JSON.stringify(e)));
  const owner=randomUUID(),occurrenceId=randomUUID();
  const occurrence=(version=1,startOffset=8*3600000)=>({id:randomUUID(),type:'workout.occurrence.changed.v1',producer:'workout',schemaVersion:1,occurredAt:now().toISOString(),
    aggregateId:occurrenceId,aggregateVersion:version,correlationId:randomUUID(),data:{occurrenceId,userId:owner,status:'SCHEDULED',
      startAt:new Date(time.getTime()+startOffset).toISOString(),endAt:new Date(time.getTime()+startOffset+3000000).toISOString(),timeZone:'Asia/Ho_Chi_Minh'}});
  const session=(sessionId,status,version,user=owner,occ=occurrenceId)=>({id:randomUUID(),type:'workout.session.changed.v1',producer:'workout',schemaVersion:1,occurredAt:now().toISOString(),
    aggregateId:sessionId,aggregateVersion:version,correlationId:randomUUID(),data:{sessionId,userId:user,occurrenceId:occ,status,timeZone:'Asia/Ho_Chi_Minh',
      ...(['COMPLETED','PARTIALLY_COMPLETED'].includes(status)?{completedAt:now().toISOString()}:{})}});
  const jobs=async version=>(await db.query('SELECT channel,status,error_code FROM delivery_jobs WHERE source_ref=$1 AND source_version=$2 ORDER BY channel',[occurrenceId,version])).rows;

  await accept(occurrence(1));
  assert.equal((await jobs(1)).find(j=>j.channel==='IN_APP').status,'PENDING');

  const sessionId=randomUUID();
  await accept(session(sessionId,'STARTED',1));
  assert.equal((await jobs(1)).find(j=>j.channel==='IN_APP').status,'PENDING','a started session keeps the reminder');

  const done=session(sessionId,'PARTIALLY_COMPLETED',2);
  await accept(done);await accept(done);
  for(const job of await jobs(1))assert.equal(job.status,'CANCELED');
  assert.equal((await jobs(1)).find(j=>j.channel==='IN_APP').error_code,'OCCURRENCE_COMPLETED');
  assert.equal((await db.query('SELECT count(*)::int AS n FROM occurrence_completions WHERE occurrence_id=$1',[occurrenceId])).rows[0].n,1);

  await assert.rejects(accept({...done,data:{...done.data,status:'COMPLETED'}}),/reused/,'same event id with other content is rejected');

  // Moving the occurrence later, or changing preferences, does not bring the reminder back.
  await accept(occurrence(2,9*3600000));
  for(const job of await jobs(2))assert.equal(job.error_code,'OCCURRENCE_COMPLETED','also e-mail, which is off by default');
  const prefs=new ReminderPreferences(db,now),current=await prefs.get(owner);
  await prefs.update(owner,{reminderInAppEnabled:true,reminderEmailEnabled:true,leadMinutes:30},current.version);
  for(const job of await jobs(2)){assert.equal(job.status,'CANCELED');assert.equal(job.error_code,'OCCURRENCE_COMPLETED','turning e-mail on does not revive it');}

  // A session of another user cannot complete this occurrence; a session without occurrence is ignored.
  await assert.rejects(accept(session(randomUUID(),'COMPLETED',2,randomUUID())),/owner/);
  const loose=session(randomUUID(),'COMPLETED',2);delete loose.data.occurrenceId;
  await accept(loose);
  assert.equal((await db.query('SELECT outcome FROM inbox_events WHERE event_id=$1',[loose.id])).rows[0].outcome,'IGNORED_STATE');
});
