// Trigger: EventBridge schedule (every 5 minutes). Marks scans that exceeded MAX_SCAN_MINUTES as TIMED_OUT.
import { StopTaskCommand } from '@aws-sdk/client-ecs';
import { ScanCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, ecs } from '../shared/clients.js';
import { SCAN_FIELD_PREFIX, STATUS } from '../shared/constants.js';
import { transitionScan } from '../shared/jobStore.js';
import { log } from '../shared/log.js';
import { isTerminal } from '../shared/states.js';

export async function handle(_event, deps) {
  const table = process.env.JOBS_TABLE;
  const cutoff = new Date(deps.now() - Number(process.env.MAX_SCAN_MINUTES) * 60_000).toISOString();

  // A table scan is fine at MVP volume; switch to a status GSI if the table grows.
  let startKey;
  do {
    const page = await deps.ddb.send(new ScanCommand({
      TableName: table,
      FilterExpression: '#st = :queued AND createdAt < :cutoff',
      ExpressionAttributeNames: { '#st': 'status' },
      ExpressionAttributeValues: { ':queued': STATUS.QUEUED, ':cutoff': cutoff },
      ExclusiveStartKey: startKey,
    }));

    for (const job of page.Items ?? []) {
      for (const scanType of job.scanTypes) {
        const prefix = SCAN_FIELD_PREFIX[scanType];
        if (isTerminal(job[`${prefix}Status`])) continue;

        const updated = await transitionScan(deps.ddb, table, { jobId: job.jobId, scanType, to: STATUS.TIMED_OUT });
        if (!updated) continue;
        log('warn', 'scan timed out', { jobId: job.jobId, scanType, createdAt: job.createdAt });

        const taskArn = job[`${prefix}TaskArn`];
        if (taskArn) {
          await deps.ecs.send(new StopTaskCommand({ cluster: process.env.ECS_CLUSTER, task: taskArn, reason: 'ReleaseGuard timeout' }))
            .catch((err) => log('warn', 'could not stop timed-out task', { jobId: job.jobId, error: err.message }));
        }
      }
    }
    startKey = page.LastEvaluatedKey;
  } while (startKey);
}

// The Lambda runtime passes (event, context, callback), so dependencies are bound here rather than as a parameter.
export const handler = (event) => handle(event, { ddb, ecs, now: () => Date.now() });
