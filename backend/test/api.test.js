import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handle as createScan } from '../src/handlers/createScan.js';
import { handle as getReport } from '../src/handlers/getReport.js';
import { handle as getScan } from '../src/handlers/getScan.js';
import { handle as listScans } from '../src/handlers/listScans.js';
import { scanUrlFor } from '../src/shared/targets.js';
import { fakeClient } from './fakes.js';

const sha = 'b'.repeat(40);
Object.assign(process.env, {
  JOBS_TABLE: 'jobs',
  SCAN_QUEUE_URL: 'q',
  ARTIFACTS_BUCKET: 'artifacts',
  APPROVED_TARGETS: JSON.stringify([
    { id: 'team-test-api', name: 'Test API', baseUrl: 'https://api.test.example', scanPath: '/api/users' },
  ]),
});

const post = (body) => ({ body: JSON.stringify(body) });
const messages = (sqs) => sqs.calls.map((c) => JSON.parse(c.input.MessageBody));

test('createScan queues one message per scan type on one job row', async () => {
  const ddb = fakeClient();
  const sqs = fakeClient();
  const res = await createScan(post({
    scanType: 'BOTH', repoId: 'team/api', commitSha: sha, sourceKey: 'source/web/u_1/source.zip', targetId: 'team-test-api',
  }), { ddb, sqs });

  assert.equal(res.statusCode, 202);
  const { jobId } = JSON.parse(res.body);
  const item = ddb.calls[0].input.Item;
  assert.equal(item.jobId, jobId);
  assert.deepEqual(item.scanTypes, ['SAST', 'PENTEST']);
  assert.equal(item.sastStatus, 'QUEUED');
  assert.equal(item.pentestStatus, 'QUEUED');
  assert.equal(item.trigger, 'web');
  assert.deepEqual(messages(sqs), [
    { jobId, scanType: 'SAST', sourceKey: 'source/web/u_1/source.zip', targetId: null },
    { jobId, scanType: 'PENTEST', sourceKey: null, targetId: 'team-test-api' },
  ]);
});

test('createScan PENTEST does not store a sourceKey', async () => {
  const ddb = fakeClient();
  const sqs = fakeClient();
  await createScan(post({ scanType: 'PENTEST', repoId: 'web', targetId: 'team-test-api', sourceKey: 'source/x' }), { ddb, sqs });
  assert.equal(ddb.calls[0].input.Item.sourceKey, undefined);
  assert.equal(messages(sqs)[0].sourceKey, null);
});

test('createScan rejects unapproved targets and bad JSON without creating a job', async () => {
  const ddb = fakeClient();
  const sqs = fakeClient();
  const bad = await createScan(post({ scanType: 'PENTEST', repoId: 'web', targetId: 'https://evil.example' }), { ddb, sqs });
  assert.equal(bad.statusCode, 400);
  assert.match(JSON.parse(bad.body).error, /not an approved target/);
  assert.equal((await createScan({ body: '{oops' }, { ddb, sqs })).statusCode, 400);
  assert.equal(ddb.calls.length + sqs.calls.length, 0);
});

test('getScan returns the row without task ARNs, 404 when missing', async () => {
  const row = { jobId: 'j1', status: 'RUNNING', sastStatus: 'RUNNING', sastTaskArn: 'arn:task' };
  const ok = await getScan({ pathParameters: { jobId: 'j1' } }, { ddb: fakeClient(() => ({ Item: row })) });
  assert.equal(ok.statusCode, 200);
  assert.deepEqual(JSON.parse(ok.body), { jobId: 'j1', status: 'RUNNING', sastStatus: 'RUNNING' });

  const missing = await getScan({ pathParameters: { jobId: 'nope' } }, { ddb: fakeClient(() => ({})) });
  assert.equal(missing.statusCode, 404);
});

test('listScans queries repo history newest first and pages with nextToken', async () => {
  const last = { jobId: 'j2', repoId: 'team/api', createdAt: '2026-12-01T00:00:00Z' };
  const ddb = fakeClient(() => ({ Items: [{ jobId: 'j3', createdAt: 'x' }], LastEvaluatedKey: last }));
  const res = await listScans({ queryStringParameters: { repoId: 'team/api', limit: '5' } }, { ddb });

  const q = ddb.calls[0].input;
  assert.equal(q.IndexName, 'repo-history');
  assert.equal(q.ScanIndexForward, false);
  assert.equal(q.Limit, 5);
  const { items, nextToken } = JSON.parse(res.body);
  assert.equal(items.length, 1);

  await listScans({ queryStringParameters: { repoId: 'team/api', nextToken } }, { ddb });
  assert.deepEqual(ddb.calls[1].input.ExclusiveStartKey, last);
});

test('listScans validates repoId, limit and nextToken', async () => {
  const ddb = fakeClient();
  for (const qs of [{}, { repoId: 'r', limit: '0' }, { repoId: 'r', limit: '500' }, { repoId: 'r', nextToken: '!!' }]) {
    assert.equal((await listScans({ queryStringParameters: qs }, { ddb })).statusCode, 400, JSON.stringify(qs));
  }
  assert.equal(ddb.calls.length, 0);
});

test('GET /commits/{sha} queries commit history, newest first', async () => {
  const ddb = fakeClient(() => ({ Items: [{ jobId: 'a', createdAt: '1' }, { jobId: 'b', createdAt: '2' }] }));
  const res = await listScans({ pathParameters: { sha } }, { ddb });
  assert.equal(ddb.calls[0].input.IndexName, 'commit-history');
  assert.deepEqual(JSON.parse(res.body).items.map((j) => j.jobId), ['b', 'a']);
  assert.equal((await listScans({ pathParameters: { sha: 'abc' } }, { ddb })).statusCode, 400);
});

test('getReport presigns the requested scan report', async () => {
  const row = { jobId: 'j1', scanTypes: ['SAST', 'PENTEST'], pentestReportKey: 'reports/j1/pentest.json' };
  const presigned = [];
  const deps = {
    ddb: fakeClient(() => ({ Item: row })),
    presign: async (cmd, expiresIn) => (presigned.push({ ...cmd.input, expiresIn }), 'https://signed'),
  };

  const ok = await getReport({ pathParameters: { jobId: 'j1' }, queryStringParameters: { scan: 'PENTEST' } }, deps);
  assert.equal(ok.statusCode, 200);
  assert.deepEqual(JSON.parse(ok.body), { url: 'https://signed', expiresIn: 900 });
  assert.equal(presigned[0].Key, 'reports/j1/pentest.json');

  const notYet = await getReport({ pathParameters: { jobId: 'j1' }, queryStringParameters: { scan: 'SAST' } }, deps);
  assert.equal(notYet.statusCode, 404);
  const ambiguous = await getReport({ pathParameters: { jobId: 'j1' } }, deps);
  assert.equal(ambiguous.statusCode, 400);
});

test('scanUrlFor joins baseUrl and scanPath', () => {
  assert.equal(scanUrlFor({ baseUrl: 'https://api.test.example', scanPath: '/api/users' }), 'https://api.test.example/api/users');
  assert.equal(scanUrlFor({ baseUrl: 'https://api.test.example/' }), 'https://api.test.example/');
  assert.equal(scanUrlFor({ baseUrl: 'https://api.test.example', scanPath: '/api/user?id=1' }), 'https://api.test.example/api/user?id=1');
});
