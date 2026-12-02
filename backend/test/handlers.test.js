import { test } from 'node:test';
import assert from 'node:assert/strict';
import { marshall } from '@aws-sdk/util-dynamodb';
import { handle as dispatcher } from '../src/handlers/dispatcher.js';
import { handle as finalizer } from '../src/handlers/finalizer.js';
import { handle as sourceUploaded, jobIdFor } from '../src/handlers/sourceUploaded.js';
import { handle as taskStateChange } from '../src/handlers/taskStateChange.js';
import { conditionalFailure, fakeClient } from './fakes.js';

const sha = 'c'.repeat(40);
Object.assign(process.env, {
  JOBS_TABLE: 'jobs', SCAN_QUEUE_URL: 'q', ECS_CLUSTER: 'c', SAST_TASK_DEFINITION: 'td',
  WORKER_SUBNETS: 's1,s2', SAST_SECURITY_GROUP: 'sg-sast', PENTEST_SECURITY_GROUP: 'sg-pentest',
  PENTEST_TASK_DEFINITION: 'td-pentest', GITHUB_TOKEN_SECRET: 'gh-token',
});

const s3Record = (key, sequencer = '001') => ({
  eventTime: '2026-11-18T10:00:00.000Z',
  s3: { bucket: { name: 'artifacts' }, object: { key, sequencer } },
});

test('sourceUploaded creates one SAST job per upload and queues it', async () => {
  const ddb = fakeClient();
  const sqs = fakeClient();
  const record = s3Record(`source/github/team/api/${sha}/source.zip`);
  await sourceUploaded({ Records: [record] }, { ddb, sqs });

  const item = ddb.calls[0].input.Item;
  assert.equal(item.jobId, jobIdFor(record));
  assert.equal(item.repoId, 'team/api');
  assert.equal(item.commitSha, sha);
  assert.deepEqual(JSON.parse(sqs.calls[0].input.MessageBody).scanType, 'SAST');
  assert.equal(jobIdFor(record), jobIdFor(s3Record(record.s3.object.key)), 'redelivered event, same job');
  assert.notEqual(jobIdFor(record), jobIdFor(s3Record(record.s3.object.key, '002')), 're-upload, new job');
});

test('sourceUploaded ignores unexpected keys', async () => {
  const ddb = fakeClient();
  await sourceUploaded({ Records: [s3Record('source/github/oops.zip')] }, { ddb, sqs: fakeClient() });
  assert.equal(ddb.calls.length, 0);
});

const sqsEvent = { Records: [{ body: JSON.stringify({ jobId: 'j1', scanType: 'SAST', sourceKey: 'k' }) }] };

test('dispatcher starts a private Fargate task and marks the scan DISPATCHED', async () => {
  const ddb = fakeClient((name) => (name === 'GetCommand' ? { Item: { jobId: 'j1', sastStatus: 'QUEUED' } } : { Attributes: {} }));
  const ecs = fakeClient(() => ({ tasks: [{ taskArn: 'arn:task' }], failures: [] }));
  await dispatcher(sqsEvent, { ddb, ecs });

  const run = ecs.calls[0].input;
  assert.equal(run.networkConfiguration.awsvpcConfiguration.assignPublicIp, 'DISABLED');
  assert.deepEqual(run.networkConfiguration.awsvpcConfiguration.subnets, ['s1', 's2']);
  assert.deepEqual(run.networkConfiguration.awsvpcConfiguration.securityGroups, ['sg-sast']);
  assert.equal(run.clientToken, 'j1-sast');
  assert.equal(ddb.calls[1].input.ExpressionAttributeValues[':to'], 'DISPATCHED');
});

test('dispatcher skips scans that are no longer QUEUED', async () => {
  const ddb = fakeClient(() => ({ Item: { jobId: 'j1', sastStatus: 'RUNNING' } }));
  const ecs = fakeClient();
  await dispatcher(sqsEvent, { ddb, ecs });
  assert.equal(ecs.calls.length, 0);
});

test('dispatcher throws on RunTask failures so SQS retries', async () => {
  const ddb = fakeClient(() => ({ Item: { jobId: 'j1', sastStatus: 'QUEUED' } }));
  const ecs = fakeClient(() => ({ tasks: [], failures: [{ reason: 'RESOURCE:CPU' }] }));
  await assert.rejects(dispatcher(sqsEvent, { ddb, ecs }), /RunTask failed/);
});

test('taskStateChange marks a crashed worker ERROR', async () => {
  const ddb = fakeClient(() => ({ Attributes: {} }));
  const detail = {
    stoppedReason: 'Essential container in task exited',
    containers: [{ name: 'worker', exitCode: 137 }],
    overrides: { containerOverrides: [{ name: 'worker', environment: [{ name: 'JOB_ID', value: 'j1' }, { name: 'SCAN_TYPE', value: 'SAST' }] }] },
  };
  await taskStateChange({ detail }, { ddb });
  const { input } = ddb.calls[0];
  assert.equal(input.ExpressionAttributeValues[':to'], 'ERROR');
  assert.ok(Object.values(input.ExpressionAttributeValues).includes('WORKER_CRASHED'));
});

function streamRecord(eventName, newImage, oldImage) {
  return { eventName, dynamodb: { NewImage: marshall(newImage), ...(oldImage && { OldImage: marshall(oldImage) }) } };
}

function fakeGithub() {
  const posts = [];
  const fetch = async (url, init) => {
    posts.push({ url, body: JSON.parse(init.body) });
    return { ok: true, text: async () => '' };
  };
  return { posts, fetch };
}

const baseJob = { jobId: 'j1', repoId: 'team/api', commitSha: sha, scanTypes: ['SAST'], createdAt: '2026-11-18T10:00:00.000Z', trigger: 'github' };

test('finalizer posts pending for a new job with a commit', async () => {
  const gh = fakeGithub();
  const secrets = fakeClient(() => ({ SecretString: 'token' }));
  await finalizer({ Records: [streamRecord('INSERT', { ...baseJob, status: 'QUEUED', sastStatus: 'QUEUED' })] }, { ddb: fakeClient(), secrets, fetch: gh.fetch });
  assert.equal(gh.posts[0].url, `https://api.github.com/repos/team/api/statuses/${sha}`);
  assert.equal(gh.posts[0].body.state, 'pending');
  assert.equal(gh.posts[0].body.context, 'releaseguard/scan');
});

test('finalizer sets the overall result once all scans finish, then posts it', async () => {
  const gh = fakeGithub();
  const secrets = fakeClient(() => ({ SecretString: 'token' }));
  const ddb = fakeClient();
  const done = { ...baseJob, status: 'QUEUED', sastStatus: 'COMPLETED', sastVerdict: 'FAIL', sastCounts: { HIGH: 2, MEDIUM: 0, LOW: 0, INFO: 0 } };

  await finalizer({ Records: [streamRecord('MODIFY', done, { ...done, sastStatus: 'RUNNING' })] }, { ddb, secrets, fetch: gh.fetch });
  assert.equal(ddb.calls[0].input.ExpressionAttributeValues[':f0'], 'COMPLETED');
  assert.equal(gh.posts.length, 0, 'GitHub is told on the next stream record');

  const finalized = { ...done, status: 'COMPLETED', verdict: 'FAIL', finalizedAt: '2026-11-18T10:01:00.000Z' };
  await finalizer({ Records: [streamRecord('MODIFY', finalized, done)] }, { ddb, secrets, fetch: gh.fetch });
  assert.equal(gh.posts[0].body.state, 'failure');
  assert.match(gh.posts[0].body.description, /2 high/);
});

test('finalizer sends one SNS alert when a pentest finishes with problems', async () => {
  process.env.ALERT_TOPIC_ARN = 'arn:aws:sns:us-east-1:123456789012:alerts';
  try {
    const sns = fakeClient();
    const done = { ...baseJob, scanTypes: ['PENTEST'], targetId: 'team-test-api', pentestStatus: 'COMPLETED', pentestVerdict: 'WARNING' };
    const finalized = { ...done, status: 'COMPLETED', verdict: 'WARNING', finalizedAt: '2026-11-18T10:01:00.000Z' };
    await finalizer({ Records: [streamRecord('MODIFY', finalized, done)] }, { ddb: fakeClient(), secrets: fakeClient(() => ({ SecretString: 'token' })), sns, fetch: fakeGithub().fetch });
    assert.equal(sns.calls.length, 1);
    assert.equal(sns.calls[0].input.TopicArn, process.env.ALERT_TOPIC_ARN);
    assert.match(sns.calls[0].input.Subject, /pentest WARNING/);

    await finalizer({ Records: [streamRecord('MODIFY', { ...finalized, verdict: 'WARNING' }, finalized)] }, { ddb: fakeClient(), secrets: fakeClient(() => ({ SecretString: 'token' })), sns, fetch: fakeGithub().fetch });
    assert.equal(sns.calls.length, 1, 'later stream records do not alert again');
  } finally {
    delete process.env.ALERT_TOPIC_ARN;
  }
});

test('finalizer does not finalize twice', async () => {
  const ddb = fakeClient(() => { throw conditionalFailure(); });
  const done = { ...baseJob, status: 'QUEUED', sastStatus: 'ERROR' };
  await finalizer({ Records: [streamRecord('MODIFY', done, { ...done, sastStatus: 'RUNNING' })] }, { ddb, secrets: fakeClient(), fetch: fakeGithub().fetch });
});
