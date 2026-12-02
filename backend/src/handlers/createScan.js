// POST /scans. Contract: docs/contracts/api.md
import { randomUUID } from 'node:crypto';
import { SendMessageCommand } from '@aws-sdk/client-sqs';
import { ddb, sqs } from '../shared/clients.js';
import { SCAN_TYPES } from '../shared/constants.js';
import { json, parseBody } from '../shared/http.js';
import { createJob } from '../shared/jobStore.js';
import { log } from '../shared/log.js';
import { parseApprovedTargets } from '../shared/targets.js';
import { validateScanRequest } from '../shared/validate.js';

export async function handle(event, deps) {
  const body = parseBody(event);
  if (body === undefined) return json(400, { error: 'body must be valid JSON' });

  const { errors, scanTypes } = validateScanRequest(body, parseApprovedTargets());
  if (errors.length) return json(400, { error: errors.join('; ') });

  const hasSast = scanTypes.includes(SCAN_TYPES.SAST);
  const hasPentest = scanTypes.includes(SCAN_TYPES.PENTEST);
  const job = {
    jobId: `j_${randomUUID().replace(/-/g, '').slice(0, 24)}`,
    repoId: body.repoId,
    commitSha: body.commitSha,
    scanTypes,
    sourceKey: hasSast ? body.sourceKey : undefined,
    targetId: hasPentest ? body.targetId : undefined,
    trigger: 'web',
    createdAt: new Date().toISOString(),
  };
  await createJob(deps.ddb, process.env.JOBS_TABLE, job);

  for (const scanType of scanTypes) {
    await deps.sqs.send(new SendMessageCommand({
      QueueUrl: process.env.SCAN_QUEUE_URL,
      MessageBody: JSON.stringify({
        jobId: job.jobId,
        scanType,
        sourceKey: scanType === SCAN_TYPES.SAST ? job.sourceKey : null,
        targetId: scanType === SCAN_TYPES.PENTEST ? job.targetId : null,
      }),
    }));
  }
  log('info', 'job created', { jobId: job.jobId, scanTypes, repoId: job.repoId, targetId: job.targetId });
  return json(202, { jobId: job.jobId, status: 'QUEUED' });
}

export const handler = (event) => handle(event, { ddb, sqs });
