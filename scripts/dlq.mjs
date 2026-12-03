// Dead-letter queue tool (T73).
//   node scripts/dlq.mjs list <email|workout> [--limit 20]
//   node scripts/dlq.mjs replay <email|workout> [--limit 20]
// `list` shows each message's id, type, original routing key and death reason without removing it.
// `replay` moves messages back to the work queue through `smartgym.<kind>.requeue.v1` with the
// original routing key and a fresh attempt counter. Needs AMQP_ADMIN_URL (and AMQP_CA_FILE for amqps).
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';

const require = createRequire(new URL('../backend/apps/notification/package.json', import.meta.url));
const { connect } = require('amqplib');

const QUEUES = { email: 'smartgym.notification.email', workout: 'smartgym.notification.workout' };
const [command, kind, ...rest] = process.argv.slice(2);
const limitIndex = rest.indexOf('--limit');
const limit = limitIndex >= 0 ? Number(rest[limitIndex + 1]) : 20;
if (!['list', 'replay'].includes(command) || !QUEUES[kind] || !Number.isInteger(limit) || limit < 1 || limit > 1000) {
  console.error('Usage: node scripts/dlq.mjs <list|replay> <email|workout> [--limit N]');
  process.exit(2);
}
const url = process.env.AMQP_ADMIN_URL;
if (!url) { console.error('AMQP_ADMIN_URL is required'); process.exit(2); }

const dead = QUEUES[kind] + '.dlq.v1';
const requeue = 'smartgym.' + kind + '.requeue.v1';
const connection = await connect(url, { timeout: 5000, ...(process.env.AMQP_CA_FILE ? { ca: await readFile(process.env.AMQP_CA_FILE) } : {}) });
connection.on('error', () => {});
try {
  const channel = await connection.createConfirmChannel();
  const { messageCount } = await channel.checkQueue(dead);
  console.log(`${dead}: ${messageCount} message(s)`);
  const held = [];
  for (let i = 0; i < Math.min(limit, messageCount); i++) {
    const message = await channel.get(dead, { noAck: false });
    if (!message) break;
    const death = message.properties.headers?.['x-death']?.[0];
    const routingKey = death?.['routing-keys']?.[0] ?? message.properties.type;
    const info = { messageId: message.properties.messageId, type: message.properties.type, routingKey,
      reason: death?.reason, attempts: message.properties.headers?.['x-smartgym-attempts'] ?? 0 };
    if (command === 'list') {
      console.log(JSON.stringify(info));
      held.push(message);
      continue;
    }
    if (!routingKey) { console.log('skip (no routing key): ' + info.messageId); held.push(message); continue; }
    const { 'x-death': _death, 'x-first-death-exchange': _a, 'x-first-death-queue': _b, 'x-first-death-reason': _c,
      'x-last-death-exchange': _d, 'x-last-death-queue': _e, 'x-last-death-reason': _f, ...headers } = message.properties.headers ?? {};
    await new Promise((resolve, reject) => channel.publish(requeue, routingKey, message.content,
      { ...message.properties, persistent: true, headers: { ...headers, 'x-smartgym-attempts': 0 } }, error => error ? reject(error) : resolve()));
    channel.ack(message);
    console.log('replayed ' + info.messageId);
  }
  // Listed or skipped messages go back to the DLQ unchanged.
  for (const message of held) channel.nack(message, false, true);
  await channel.waitForConfirms();
} finally {
  await connection.close().catch(() => {});
}
