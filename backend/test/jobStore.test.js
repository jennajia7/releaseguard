import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createJob, finalizeOverall, transitionScan } from '../src/shared/jobStore.js';
import { conditionalFailure, fakeClient } from './fakes.js';

test('transitionScan only allows forward moves and sets extra fields', async () => {
  const ddb = fakeClient(() => ({ Attributes: { jobId: 'j1' } }));
  const row = await transitionScan(ddb, 'jobs', { jobId: 'j1', scanType: 'SAST', to: 'RUNNING', fields: { sastStartedAt: 't', skip: undefined } });
  assert.deepEqual(row, { jobId: 'j1' });

  const { input } = ddb.calls[0];
  assert.equal(input.ConditionExpression, '#s IN (:p0)');
  assert.equal(input.ExpressionAttributeValues[':p0'], 'DISPATCHED');
  assert.equal(input.ExpressionAttributeNames['#s'], 'sastStatus');
  assert.equal(input.UpdateExpression, 'SET #s = :to, #f0 = :f0');
});

test('transitionScan returns null on a stale or duplicate event', async () => {
  const ddb = fakeClient(() => { throw conditionalFailure(); });
  assert.equal(await transitionScan(ddb, 'jobs', { jobId: 'j1', scanType: 'SAST', to: 'COMPLETED' }), null);
});

test('createJob queues every requested scan and refuses duplicates', async () => {
  const ddb = fakeClient();
  assert.equal(await createJob(ddb, 'jobs', { jobId: 'j1', scanTypes: ['SAST', 'PENTEST'] }), true);
  const { Item } = ddb.calls[0].input;
  assert.equal(Item.status, 'QUEUED');
  assert.equal(Item.sastStatus, 'QUEUED');
  assert.equal(Item.pentestStatus, 'QUEUED');

  const dup = fakeClient(() => { throw conditionalFailure(); });
  assert.equal(await createJob(dup, 'jobs', { jobId: 'j1', scanTypes: ['SAST'] }), false);
});

test('finalizeOverall omits the verdict for failed jobs', async () => {
  const ddb = fakeClient();
  await finalizeOverall(ddb, 'jobs', 'j1', { status: 'ERROR', verdict: null, finalizedAt: 't' });
  assert.ok(!Object.values(ddb.calls[0].input.ExpressionAttributeNames).includes('verdict'));
});
