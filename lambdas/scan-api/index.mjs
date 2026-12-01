// ReleaseGuard pentest scan API (Lambda behind an API Gateway HTTP API).
//
// Routes:
//   GET  /targets          -> approved target IDs (never the URLs)
//   POST /scans            -> { targetId } : check the allowlist, start a Fargate scan
//   GET  /scans            -> recent scans with their summaries
//   GET  /scans/{jobId}    -> status of one scan, plus the report when it is done
//
// The allowlist is checked here AND again inside the worker (slide 6: both check),
// so a request edited to bypass the dashboard dropdown is still refused.
//
// This is a thin pentest API for the dashboard. It keeps the same request and
// response shapes that the team's job API (API Gateway + Lambda + DynamoDB) will use.

import { ECSClient, ListTasksCommand, DescribeTasksCommand, RunTaskCommand } from '@aws-sdk/client-ecs';
import { S3Client, GetObjectCommand, ListObjectsV2Command } from '@aws-sdk/client-s3';
import { SSMClient, GetParameterCommand } from '@aws-sdk/client-ssm';

const ecs = new ECSClient({});
const s3 = new S3Client({});
const ssm = new SSMClient({});

const CLUSTER = process.env.CLUSTER;
const TASK_DEFINITION = process.env.TASK_DEFINITION;
const SUBNETS = (process.env.SUBNETS || '').split(',').filter(Boolean);
const SECURITY_GROUP = process.env.SECURITY_GROUP;
const BUCKET = process.env.REPORTS_BUCKET;
const ALLOWLIST_PARAM = process.env.ALLOWLIST_PARAM || '/rg/pentest/allowlist';
const RECENT_LIMIT = 15;

const TARGET_ID_PATTERN = /^[a-z0-9-]{1,40}$/;
const JOB_ID_PATTERN = /^job-[0-9]{8}-[0-9]{6}-[a-z0-9]{4}$/;

function reply(statusCode, body) {
  return {
    statusCode,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  };
}

function log(event, data = {}) {
  console.log(JSON.stringify({ event, ...data }));
}

async function loadAllowlist() {
  const response = await ssm.send(new GetParameterCommand({ Name: ALLOWLIST_PARAM }));

  return JSON.parse(response.Parameter.Value);
}

function newJobId() {
  const now = new Date();
  const pad = (value) => {
    return String(value).padStart(2, '0');
  };

  const date = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}`;
  const time = `${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}`;
  const suffix = Math.random().toString(36).slice(2, 6).padEnd(4, '0');

  return `job-${date}-${time}-${suffix}`;
}

async function readReport(jobId) {
  try {
    const response = await s3.send(
      new GetObjectCommand({ Bucket: BUCKET, Key: `reports/${jobId}/pentest.json` }),
    );
    const text = await response.Body.transformToString();

    return JSON.parse(text);
  } catch (error) {
    if (error.name === 'NoSuchKey') {
      return null;
    }

    throw error;
  }
}

async function findTask(jobId) {
  const arns = [];

  for (const desiredStatus of ['RUNNING', 'STOPPED']) {
    const listed = await ecs.send(
      new ListTasksCommand({ cluster: CLUSTER, startedBy: jobId, desiredStatus }),
    );

    arns.push(...listed.taskArns);
  }

  if (arns.length === 0) {
    return null;
  }

  const described = await ecs.send(new DescribeTasksCommand({ cluster: CLUSTER, tasks: arns }));

  return described.tasks[0] || null;
}

function statusFromReport(report) {
  if (report.status === 'REJECTED') {
    return 'REJECTED';
  }

  return 'COMPLETED';
}

async function listTargets() {
  const allowlist = await loadAllowlist();

  return reply(200, { targets: Object.keys(allowlist).sort() });
}

async function startScan(event) {
  let body;

  try {
    body = JSON.parse(event.body || '{}');
  } catch {
    return reply(400, { error: 'Request body must be JSON' });
  }

  const targetId = body.targetId;

  if (typeof targetId !== 'string' || !TARGET_ID_PATTERN.test(targetId)) {
    return reply(400, { error: 'targetId must be a short lowercase ID such as demo-api' });
  }

  const allowlist = await loadAllowlist();

  if (!allowlist[targetId]) {
    log('SCAN_REFUSED', { targetId, reason: 'not in allowlist' });

    return reply(403, { error: `Target "${targetId}" is not on the approved list`, targetId });
  }

  const jobId = newJobId();

  const result = await ecs.send(
    new RunTaskCommand({
      cluster: CLUSTER,
      taskDefinition: TASK_DEFINITION,
      launchType: 'FARGATE',
      startedBy: jobId,
      networkConfiguration: {
        awsvpcConfiguration: {
          subnets: SUBNETS,
          securityGroups: [SECURITY_GROUP],
          assignPublicIp: 'ENABLED',
        },
      },
      overrides: {
        containerOverrides: [
          {
            name: 'worker',
            environment: [
              { name: 'JOB_ID', value: jobId },
              { name: 'TARGET_ID', value: targetId },
            ],
          },
        ],
      },
    }),
  );

  if (!result.tasks || result.tasks.length === 0) {
    const reason = result.failures?.[0]?.reason || 'unknown';

    log('SCAN_START_FAILED', { jobId, targetId, reason });

    return reply(502, { error: `Fargate could not start the scan: ${reason}` });
  }

  log('SCAN_STARTED', { jobId, targetId });

  return reply(202, { jobId, targetId, status: 'PENDING', startedAt: new Date().toISOString() });
}

async function getScan(jobId) {
  if (!JOB_ID_PATTERN.test(jobId)) {
    return reply(400, { error: 'Invalid job ID' });
  }

  const report = await readReport(jobId);

  if (report) {
    return reply(200, { jobId, status: statusFromReport(report), report });
  }

  const task = await findTask(jobId);

  if (!task) {
    return reply(404, { error: 'Scan not found', jobId });
  }

  if (task.lastStatus === 'STOPPED') {
    const container = task.containers?.[0] || {};

    return reply(200, {
      jobId,
      status: 'ERROR',
      error: container.reason || task.stoppedReason || `exit code ${container.exitCode}`,
    });
  }

  // PROVISIONING / PENDING / ACTIVATING -> PENDING, RUNNING -> RUNNING
  const status = task.lastStatus === 'RUNNING' ? 'RUNNING' : 'PENDING';

  return reply(200, { jobId, status, taskStatus: task.lastStatus });
}

async function listScans() {
  const listed = await s3.send(new ListObjectsV2Command({ Bucket: BUCKET, Prefix: 'reports/' }));

  const objects = (listed.Contents || [])
    .filter((item) => {
      return item.Key.endsWith('/pentest.json');
    })
    .sort((a, b) => {
      return b.LastModified - a.LastModified;
    })
    .slice(0, RECENT_LIMIT);

  const scans = [];

  for (const item of objects) {
    const jobId = item.Key.split('/')[1];
    const report = await readReport(jobId);

    scans.push({
      jobId,
      targetId: report?.targetId,
      status: report ? statusFromReport(report) : 'UNKNOWN',
      summary: report?.summary || null,
      finishedAt: report?.finishedAt || item.LastModified.toISOString(),
    });
  }

  return reply(200, { scans });
}

export async function handler(event) {
  const method = event.requestContext?.http?.method;
  const path = event.rawPath || '/';

  try {
    // CORS preflight: API Gateway adds the CORS headers (allowed origin is the
    // dashboard only); the $default route still needs a 2xx answer here.
    if (method === 'OPTIONS') {
      return { statusCode: 204, body: '' };
    }

    if (method === 'GET' && path === '/targets') {
      return await listTargets();
    }

    if (method === 'POST' && path === '/scans') {
      return await startScan(event);
    }

    if (method === 'GET' && path === '/scans') {
      return await listScans();
    }

    if (method === 'GET' && path.startsWith('/scans/')) {
      return await getScan(decodeURIComponent(path.slice('/scans/'.length)));
    }

    return reply(404, { error: 'Not found' });
  } catch (error) {
    log('ERROR', { method, path, message: error.message });

    return reply(500, { error: 'Internal error' });
  }
}
