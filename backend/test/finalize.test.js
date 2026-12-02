import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alertFor, finalizeJob, toGithubState } from '../src/shared/finalize.js';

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

test('alerts only on a completed pentest that found problems', () => {
  const pentest = { jobId: 'j1', targetId: 'team-test-api', pentestStatus: 'COMPLETED', pentestCounts: { HIGH: 1, MEDIUM: 2, LOW: 0, INFO: 0 } };
  const alert = alertFor({ ...pentest, pentestVerdict: 'FAIL' });
  assert.equal(alert.subject, 'ReleaseGuard: pentest FAIL (j1)');
  assert.match(alert.message, /1 high, 2 medium/);
  assert.ok(alertFor({ ...pentest, pentestVerdict: 'WARNING' }));
  assert.equal(alertFor({ ...pentest, pentestVerdict: 'PASS' }), null);
  assert.equal(alertFor({ ...pentest, pentestStatus: 'ERROR' }), null);
  assert.equal(alertFor({ jobId: 'j2', sastStatus: 'COMPLETED', sastVerdict: 'FAIL' }), null, 'SAST failures block the merge instead');
});

test('the alert links to the job on the dashboard when its URL is known', () => {
  const job = { jobId: 'j_1', pentestStatus: 'COMPLETED', pentestVerdict: 'FAIL', pentestReportKey: 'reports/j_1/pentest.json' };
  assert.match(alertFor(job, { dashboardUrl: 'https://dash.example/' }).message, /^Open the report: https:\/\/dash\.example\/\?job=j_1$/m);
  assert.doesNotMatch(alertFor(job).message, /Open the report/);
  assert.match(alertFor(job).message, /Report file: reports\/j_1\/pentest.json/);
});
