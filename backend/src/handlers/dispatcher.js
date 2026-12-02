// Trigger: SQS scan queue (batch size 1). Contract: docs/contracts/sqs-message.md
import { RunTaskCommand } from '@aws-sdk/client-ecs';
import { GetCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, ecs } from '../shared/clients.js';
import { SCAN_FIELD_PREFIX, SCAN_TYPES, STATUS } from '../shared/constants.js';
import { transitionScan } from '../shared/jobStore.js';
import { log } from '../shared/log.js';

const TASK_DEFINITIONS = {
  [SCAN_TYPES.SAST]: () => process.env.SAST_TASK_DEFINITION,
  [SCAN_TYPES.PENTEST]: () => process.env.PENTEST_TASK_DEFINITION,
};

// Each scan type has its own security group: SAST may reach AWS endpoints only, pentest may also reach the
// approved target over HTTPS (decision 011).
const SECURITY_GROUPS = {
  [SCAN_TYPES.SAST]: () => process.env.SAST_SECURITY_GROUP,
  [SCAN_TYPES.PENTEST]: () => process.env.PENTEST_SECURITY_GROUP,
};

export async function handle(event, deps) {
  const table = process.env.JOBS_TABLE;

  for (const record of event.Records) {
    const msg = JSON.parse(record.body);
    const prefix = SCAN_FIELD_PREFIX[msg.scanType];

    const { Item: job } = await deps.ddb.send(new GetCommand({ TableName: table, Key: { jobId: msg.jobId } }));
    if (job?.[`${prefix}Status`] !== STATUS.QUEUED) {
      log('info', 'scan is not QUEUED; skipping duplicate message', { jobId: msg.jobId, status: job?.[`${prefix}Status`] });
      continue;
    }

    const env = [
      { name: 'JOB_ID', value: msg.jobId },
      { name: 'SCAN_TYPE', value: msg.scanType },
      { name: 'SOURCE_KEY', value: msg.sourceKey ?? '' },
      { name: 'TARGET_ID', value: msg.targetId ?? '' },
    ];
    const res = await deps.ecs.send(new RunTaskCommand({
      cluster: process.env.ECS_CLUSTER,
      taskDefinition: TASK_DEFINITIONS[msg.scanType](),
      launchType: 'FARGATE',
      count: 1,
      // Same token for the same scan: concurrent duplicates and retries cannot start a second task.
      clientToken: `${msg.jobId}-${prefix}`.slice(0, 64),
      networkConfiguration: {
        awsvpcConfiguration: {
          subnets: process.env.WORKER_SUBNETS.split(','),
          securityGroups: [SECURITY_GROUPS[msg.scanType]()],
          assignPublicIp: 'DISABLED',
        },
      },
      overrides: { containerOverrides: [{ name: 'worker', environment: env }] },
      startedBy: msg.jobId.slice(0, 36),
    }));

    if (res.failures?.length || !res.tasks?.length) {
      // Throwing returns the message to the queue; after 3 receives it moves to the DLQ.
      throw new Error(`RunTask failed for ${msg.jobId}: ${JSON.stringify(res.failures)}`);
    }

    await transitionScan(deps.ddb, table, {
      jobId: msg.jobId,
      scanType: msg.scanType,
      to: STATUS.DISPATCHED,
      fields: { [`${prefix}TaskArn`]: res.tasks[0].taskArn, [`${prefix}DispatchedAt`]: new Date().toISOString() },
    });
    log('info', 'task started', { jobId: msg.jobId, scanType: msg.scanType, taskArn: res.tasks[0].taskArn });
  }
}

// The Lambda runtime passes (event, context, callback), so dependencies are bound here rather than as a parameter.
export const handler = (event) => handle(event, { ddb, ecs });
