import test from 'node:test';
import assert from 'node:assert/strict';
import { sessionTransition } from '../../backend/apps/workout/dist/modules/sessions/sessions.service.js';

test('Workout Session allows the supported lifecycle transitions', () => {
  for (const [from, to] of [['SCHEDULED','STARTED'], ['STARTED','PAUSED'], ['PAUSED','STARTED'], ['STARTED','COMPLETED'], ['STARTED','PARTIALLY_COMPLETED'], ['STARTED','ABANDONED']]) {
    assert.doesNotThrow(() => sessionTransition(from, to));
  }
});

test('Workout Session rejects terminal and invalid transitions', () => {
  for (const [from, to] of [['COMPLETED','STARTED'], ['ABANDONED','STARTED'], ['SCHEDULED','COMPLETED'], ['PAUSED','COMPLETED']]) {
    assert.throws(() => sessionTransition(from, to), error => error?.getResponse?.().code === 'SESSION_INVALID_TRANSITION');
  }
});
