import { test } from 'node:test';
import assert from 'node:assert/strict';
import { measuredSetError, measuredSetPayload } from '../../frontend/lib/training-log.ts';
const base = { weightKg: 0, reps: 12, durationSeconds: 45, isDuration: false };
test('actual bodyweight sets retain zero kg and the exact repetitions', () => {
  assert.deepEqual(measuredSetPayload(base), { repetitions: 12, weightKg: 0 });
  assert.deepEqual(measuredSetPayload({ ...base, weightKg: 12.75 }), { repetitions: 12, weightKg: 12.75 });
});
test('invalid or blank measurements are rejected rather than clamped', () => {
  for (const weightKg of [NaN, Infinity, -1, 1001]) assert.ok(measuredSetError({ ...base, weightKg }));
  for (const reps of [NaN, 0, -1, 12.5, 501]) assert.throws(() => measuredSetPayload({ ...base, reps }));
});
test('time-based sets store seconds without inventing repetitions', () => {
  assert.deepEqual(measuredSetPayload({ ...base, isDuration: true, durationSeconds: 37 }), { durationSeconds: 37, weightKg: 0 });
  for (const durationSeconds of [NaN, 0, -1, 2.5, 14401]) assert.throws(() => measuredSetPayload({ ...base, isDuration: true, durationSeconds }));
});
