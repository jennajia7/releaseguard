// Shared vocabulary for job rows, SQS messages, and reports. See docs/contracts/job-schema.md.
// The workers import this file directly, so there is nothing else to keep in sync.

export const SCAN_TYPES = Object.freeze({ SAST: 'SAST', PENTEST: 'PENTEST' });

// Field prefix for each scan type on the job row, e.g. sastStatus, pentestReportKey.
export const SCAN_FIELD_PREFIX = Object.freeze({ SAST: 'sast', PENTEST: 'pentest' });

export const STATUS = Object.freeze({
  QUEUED: 'QUEUED',
  DISPATCHED: 'DISPATCHED',
  RUNNING: 'RUNNING',
  COMPLETED: 'COMPLETED',
  ERROR: 'ERROR',
  TIMED_OUT: 'TIMED_OUT',
});

export const TERMINAL_STATUSES = Object.freeze([STATUS.COMPLETED, STATUS.ERROR, STATUS.TIMED_OUT]);

export const VERDICT = Object.freeze({ PASS: 'PASS', WARNING: 'WARNING', FAIL: 'FAIL' });

export const ERROR_REASON = Object.freeze({
  RUNTASK_FAILED: 'RUNTASK_FAILED',
  WORKER_CRASHED: 'WORKER_CRASHED',
  TARGET_NOT_APPROVED: 'TARGET_NOT_APPROVED',
  SCANNER_ERROR: 'SCANNER_ERROR',
  SOURCE_MISSING: 'SOURCE_MISSING',
});

export const GITHUB_CONTEXT = 'releaseguard/scan';
