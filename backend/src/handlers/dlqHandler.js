// Trigger: SQS dead-letter queue. A message lands here after RunTask failed 3 times.
import { ddb } from '../shared/clients.js';
import { ERROR_REASON, STATUS } from '../shared/constants.js';
import { transitionScan } from '../shared/jobStore.js';
import { log } from '../shared/log.js';

export async function handle(event, deps) {
  for (const record of event.Records) {
    const { jobId, scanType } = JSON.parse(record.body);
    const updated = await transitionScan(deps.ddb, process.env.JOBS_TABLE, {
      jobId, scanType, to: STATUS.ERROR, fields: { errorReason: ERROR_REASON.RUNTASK_FAILED },
    });
    log('error', 'scan could not be dispatched', { jobId, scanType, marked: Boolean(updated) });
  }
}

// The Lambda runtime passes (event, context, callback), so dependencies are bound here rather than as a parameter.
export const handler = (event) => handle(event, { ddb });
