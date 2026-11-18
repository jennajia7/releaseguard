// Trigger: SQS scan queue (batch size 1). Contract: docs/contracts/sqs-message.md
export async function handler(event) {
  // TODO:
  // For the message: skip if <scan>Status is not QUEUED (duplicate delivery).
  // ECS RunTask on the worker task definition, FARGATE, private subnets, worker SG, assignPublicIp DISABLED,
  // container overrides JOB_ID / SCAN_TYPE / SOURCE_KEY / TARGET_ID.
  // On success: <scan>Status QUEUED -> DISPATCHED, <scan>DispatchedAt, <scan>TaskArn.
  // On failure (or response.failures non-empty): throw so SQS retries; after 3 receives it goes to the DLQ.
  throw new Error('dispatcher is not implemented yet');
}
