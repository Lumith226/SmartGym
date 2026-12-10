import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = async path => JSON.parse(await readFile(new URL('../../' + path, import.meta.url), 'utf8'));

test('chat knows exactly the exercises and model versions Pose runs', async () => {
  const models = await read('backend/apps/pose/data/models.json');
  const chat = await read('backend/apps/chat/data/chat-contracts.json');
  assert.deepStrictEqual(chat.models, models.map(m => ({ catalogId: m.catalogId, exercise: m.poseId, schemaVersion: m.schemaVersion, sha256: m.sha256 })));
});
