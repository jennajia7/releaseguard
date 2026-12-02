import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STATUS } from '../src/shared/constants.js';
import { allowedPreviousStatuses, canTransition } from '../src/shared/states.js';

test('happy path moves forward one step at a time', () => {
  assert.ok(canTransition(STATUS.QUEUED, STATUS.DISPATCHED));
  assert.ok(canTransition(STATUS.DISPATCHED, STATUS.RUNNING));
  assert.ok(canTransition(STATUS.RUNNING, STATUS.COMPLETED));
  assert.ok(!canTransition(STATUS.QUEUED, STATUS.COMPLETED));
});

test('terminal states never change', () => {
  for (const from of [STATUS.COMPLETED, STATUS.ERROR, STATUS.TIMED_OUT]) {
    for (const to of Object.values(STATUS)) assert.ok(!canTransition(from, to), `${from} -> ${to}`);
  }
});

test('no going backwards', () => {
  assert.ok(!canTransition(STATUS.RUNNING, STATUS.DISPATCHED));
  assert.ok(!canTransition(STATUS.DISPATCHED, STATUS.QUEUED));
});

test('ERROR and TIMED_OUT are reachable from any non-terminal state', () => {
  assert.deepEqual(allowedPreviousStatuses(STATUS.ERROR), [STATUS.QUEUED, STATUS.DISPATCHED, STATUS.RUNNING]);
  assert.deepEqual(allowedPreviousStatuses(STATUS.TIMED_OUT), [STATUS.QUEUED, STATUS.DISPATCHED, STATUS.RUNNING]);
});
