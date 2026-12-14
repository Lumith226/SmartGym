import { randomUUID } from 'node:crypto';
import { RabbitMQContainer } from '@testcontainers/rabbitmq';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { provisionEmailTopology } from '../../scripts/provision-email-topology.mjs';

// Retry queue and DLQ (T73) on a real RabbitMQ.
const require = createRequire(new URL('../../backend/apps/notification/package.json', import.meta.url));
const { connect } = require('amqplib');
const ROUTING = 'identity.email-action.requested.v1';
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

describe('Notification email consumer retry', () => {
  let container, url, publisher, connection, EmailConsumer;
  beforeAll(async () => {
    process.env.SMARTGYM_RETRY_DELAY_MS = '300';
    process.env.NOTIFICATION_MAX_ATTEMPTS = '3';
    container = await new RabbitMQContainer('rabbitmq:4.4').start();
    url = container.getAmqpUrl().replace('://', '://guest:guest@').replace(/@[^:/]+:/, '@127.0.0.1:');
    await provisionEmailTopology(url);
    ({ EmailConsumer } = await import('../../backend/apps/notification/dist/broker.js'));
    connection = await connect(url);
    publisher = await connection.createConfirmChannel();
  });
  afterAll(async () => { await connection?.close().catch(() => {}); await container?.stop(); });

  const publish = (event, content = Buffer.from(JSON.stringify(event))) => new Promise((resolve, reject) =>
    publisher.publish('smartgym.events.v1', ROUTING, content,
      { appId: 'identity', messageId: event.id, contentType: 'application/json', persistent: true }, error => error ? reject(error) : resolve()));

  it('retries a transient failure and then accepts the message', async () => {
    let calls = 0;
    const consumer = new EmailConsumer({ accept: async () => { calls++; if (calls < 3) throw new Error('database busy'); } });
    await consumer.start(url, true);
    await publish({ id: randomUUID() });
    for (let i = 0; i < 50 && calls < 3; i++) await wait(100);
    await wait(200);
    await consumer.close();
    expect(calls).toBe(3);
    expect((await publisher.checkQueue('smartgym.notification.email.dlq.v1')).messageCount).toBe(0);
  });

  it('dead-letters after the last attempt and at once for a poison message', async () => {
    const consumer = new EmailConsumer({ accept: async () => { throw new Error('always failing'); } });
    await consumer.start(url, true);
    await publish({ id: randomUUID() });
    await publish({ id: randomUUID() }, Buffer.from('{not json'));
    let dead = 0;
    for (let i = 0; i < 60 && dead < 2; i++) { await wait(100); dead = (await publisher.checkQueue('smartgym.notification.email.dlq.v1')).messageCount; }
    await consumer.close();
    expect(dead).toBe(2);
  });
});
