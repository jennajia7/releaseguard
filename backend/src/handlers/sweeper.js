// Trigger: EventBridge schedule (every 5 minutes)
export async function handler(event) {
  // TODO:
  // Find scans not terminal whose createdAt is older than MAX_SCAN_MINUTES; set <scan>Status TIMED_OUT.
  // MVP: Scan with a filter is fine at our volume.
  throw new Error('sweeper is not implemented yet');
}
