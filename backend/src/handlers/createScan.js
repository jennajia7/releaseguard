// POST /scans. Contract: docs/contracts/api.md
import { json } from '../shared/http.js';
import { parseApprovedTargets } from '../shared/targets.js';
import { validateScanRequest } from '../shared/validate.js';

export async function handler(event) {
  let body;
  try {
    body = JSON.parse(event.body ?? '');
  } catch {
    return json(400, { error: 'body must be valid JSON' });
  }

  const { errors, scanTypes } = validateScanRequest(body, parseApprovedTargets());
  if (errors.length) return json(400, { error: errors.join('; ') });

  // TODO:
  // 1. jobId = `j_${crypto.randomUUID()}`; createdAt = new Date().toISOString()
  // 2. PutItem the job row (status QUEUED, <scan>Status QUEUED for each of scanTypes),
  //    ConditionExpression attribute_not_exists(jobId)
  // 3. SendMessage to SCAN_QUEUE_URL once per scan type (docs/contracts/sqs-message.md)
  // 4. return json(202, { jobId, status: 'QUEUED' })
  return json(501, { error: 'createScan is not implemented yet', scanTypes });
}
