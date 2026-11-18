// Trigger: EventBridge 'ECS Task State Change', lastStatus STOPPED, on our cluster
export async function handler(event) {
  // TODO:
  // Find the job by the JOB_ID container override. If the container exit code is non-zero and the scan is
  // still DISPATCHED or RUNNING, set <scan>Status ERROR, errorReason WORKER_CRASHED.
  throw new Error('taskStateChange is not implemented yet');
}
