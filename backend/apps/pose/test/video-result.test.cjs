const test = require('node:test');
const assert = require('node:assert');
const models = require('../data/models.json');
const chat = require('../../chat/data/chat-contracts.json');

const model = models[0];
const table = (probability = 0.1) => model.labels.map(l => ({ key: l.key, kind: l.kind, raw_label: l.raw_label, probability, threshold: l.threshold }));
const answer = (extra) => ({ exercise: model.poseId, schema_version: model.schemaVersion, scope: 'video', quality: { usable: true }, label_results: table(), ...extra });
const rep = (n) => answer({ scope: 'rep', rep_id: n, rep_interval: { end: n * 2 } });
const load = () => import('../dist/modules/analysis/video-result.js').then(m => m.readVideoResult);

test('chat knows exactly the exercises and model versions Pose runs', () => {
  assert.deepStrictEqual(chat.models, models.map(m => ({ catalogId: m.catalogId, exercise: m.poseId, schemaVersion: m.schemaVersion, sha256: m.sha256 })));
});
test('counted video: reps are reported and the labels are marked as the last rep', async () => {
  const read = await load(), raw = answer({ scope: 'video_reps', rep_count: 2, rep_results: [rep(1), rep(2)] });
  const out = read(model, raw);
  assert.strictEqual(out.repCount, 2);
  assert.deepStrictEqual(out.reps, [{ sequence: 1, endedAtMs: 2000 }, { sequence: 2, endedAtMs: 4000 }]);
  assert.strictEqual(raw.scope, 'rep');
});
test('no completed rep: empty label table is accepted, nothing is assessed', async () => {
  const read = await load();
  assert.deepStrictEqual({ ...read(model, answer({ rep_count: 0, rep_results: [], label_results: [] })), note: '' },
    { repCount: null, reps: [], assessed: false, note: '' });
});
test('plain video answer keeps the rep count unavailable', async () => {
  assert.strictEqual((await load())(model, answer()).repCount, null);
});
test('rejects a wrong rep total, a wrong version and an incomplete table', async () => {
  const read = await load();
  assert.throws(() => read(model, answer({ scope: 'video_reps', rep_count: 3, rep_results: [rep(1)] })));
  assert.throws(() => read(model, answer({ schema_version: 'old' })));
  assert.throws(() => read(model, answer({ label_results: table().slice(1) })));
  assert.throws(() => read(model, answer({ label_results: [] })));
});
