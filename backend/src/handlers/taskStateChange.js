// Trigger: EventBridge "ECS Task State Change" with lastStatus STOPPED on our cluster.
// A worker that finished normally has already written a terminal status, so the conditional write is a no-op.
// Anything still DISPATCHED or RUNNING when its task stops crashed (or never started) and becomes ERROR.
import { ddb } from '../shared/clients.js';
import { ERROR_REASON, STATUS } from '../shared/constants.js';
import { transitionScan } from '../shared/jobStore.js';
import { log } from '../shared/log.js';

export function jobFromTask(detail) {
  const env = detail.overrides?.containerOverrides?.find((c) => c.name === 'worker')?.environment ?? [];
  const get = (name) => env.find((e) => e.name === name)?.value;
  return { jobId: get('JOB_ID'), scanType: get('SCAN_TYPE') };
}

export async function handle(event, deps) {
  const { detail } = event;
  const { jobId, scanType } = jobFromTask(detail);
  if (!jobId || !scanType) return;

  const container = detail.containers?.find((c) => c.name === 'worker');
  const updated = await transitionScan(deps.ddb, process.env.JOBS_TABLE, {
    jobId,
    scanType,
    to: STATUS.ERROR,
    fields: {
      errorReason: ERROR_REASON.WORKER_CRASHED,
      errorMessage: `${detail.stoppedReason ?? 'task stopped'}; exit code ${container?.exitCode ?? 'none'}`.slice(0, 500),
    },
  });
  if (updated) log('error', 'worker stopped without finishing', { jobId, scanType, stoppedReason: detail.stoppedReason, exitCode: container?.exitCode });
}

// The Lambda runtime passes (event, context, callback), so dependencies are bound here rather than as a parameter.
export const handler = (event) => handle(event, { ddb });
