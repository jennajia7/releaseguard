// Trigger: S3 ObjectCreated on source/github/. Creates the SAST job and queues it.
import { createHash } from 'node:crypto';
import { SendMessageCommand } from '@aws-sdk/client-sqs';
import { ddb, sqs } from '../shared/clients.js';
import { SCAN_TYPES } from '../shared/constants.js';
import { createJob } from '../shared/jobStore.js';
import { log } from '../shared/log.js';
import { parseGithubSourceKey } from '../shared/sourceKey.js';

// The same upload always maps to the same jobId, so a redelivered S3 event cannot create a second job.
// A new upload of the same commit (workflow re-run) has a new sequencer and gets a new job.
export function jobIdFor(record) {
  const { bucket, object } = record.s3;
  const digest = createHash('sha256').update(`${bucket.name}/${object.key}/${object.sequencer}`).digest('hex');
  return `j_${digest.slice(0, 24)}`;
}

export async function handle(event, deps) {
  for (const record of event.Records) {
    const key = decodeURIComponent(record.s3.object.key.replace(/\+/g, ' '));
    const parsed = parseGithubSourceKey(key);
    if (!parsed) {
      log('warn', 'ignoring upload with unexpected key', { key });
      continue;
    }

    const jobId = jobIdFor(record);
    const created = await createJob(deps.ddb, process.env.JOBS_TABLE, {
      jobId,
      ...parsed,
      scanTypes: [SCAN_TYPES.SAST],
      sourceKey: key,
      trigger: 'github',
      createdAt: record.eventTime ?? new Date().toISOString(),
    });

    // Send even when the job already existed: a previous attempt may have failed between the two calls.
    // The dispatcher ignores messages for scans that are no longer QUEUED.
    await deps.sqs.send(new SendMessageCommand({
      QueueUrl: process.env.SCAN_QUEUE_URL,
      MessageBody: JSON.stringify({ jobId, scanType: SCAN_TYPES.SAST, sourceKey: key, targetId: null }),
    }));
    log('info', created ? 'job created' : 'job already existed; message re-sent', { jobId, ...parsed });
  }
}

// The Lambda runtime passes (event, context, callback), so dependencies are bound here rather than as a parameter.
export const handler = (event) => handle(event, { ddb, sqs });
