import { test } from 'node:test';
import assert from 'node:assert/strict';
import { finalizeJob, toGithubState } from '../src/shared/finalize.js';

const both = (fields) => ({ scanTypes: ['SAST', 'PENTEST'], ...fields });

test('waits until every requested scan is terminal', () => {
  assert.equal(finalizeJob(both({ sastStatus: 'COMPLETED', sastVerdict: 'PASS', pentestStatus: 'RUNNING' })), null);
});

test('overall verdict is the worst scan verdict', () => {
  const job = both({ sastStatus: 'COMPLETED', sastVerdict: 'WARNING', pentestStatus: 'COMPLETED', pentestVerdict: 'FAIL' });
  assert.deepEqual(finalizeJob(job), { status: 'COMPLETED', verdict: 'FAIL' });
});

test('any system problem makes the job not COMPLETED', () => {
  const job = both({ sastStatus: 'COMPLETED', sastVerdict: 'PASS', pentestStatus: 'TIMED_OUT' });
  assert.deepEqual(finalizeJob(job), { status: 'TIMED_OUT', verdict: null });
  const job2 = both({ sastStatus: 'ERROR', pentestStatus: 'TIMED_OUT' });
  assert.deepEqual(finalizeJob(job2), { status: 'ERROR', verdict: null });
});

test('single scan jobs finalize on their own scan', () => {
  assert.deepEqual(finalizeJob({ scanTypes: ['SAST'], sastStatus: 'COMPLETED', sastVerdict: 'PASS' }), {
    status: 'COMPLETED',
    verdict: 'PASS',
  });
});

test('GitHub state mapping never reports a system problem as a pass', () => {
  assert.equal(toGithubState('QUEUED'), 'pending');
  assert.equal(toGithubState('RUNNING'), 'pending');
  assert.equal(toGithubState('COMPLETED', 'PASS'), 'success');
  assert.equal(toGithubState('COMPLETED', 'WARNING'), 'success');
  assert.equal(toGithubState('COMPLETED', 'FAIL'), 'failure');
  assert.equal(toGithubState('ERROR'), 'error');
  assert.equal(toGithubState('TIMED_OUT'), 'error');
});
