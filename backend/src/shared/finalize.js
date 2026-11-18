import { SCAN_FIELD_PREFIX, STATUS, VERDICT } from './constants.js';
import { isTerminal } from './states.js';

const VERDICT_RANK = { [VERDICT.PASS]: 0, [VERDICT.WARNING]: 1, [VERDICT.FAIL]: 2 };

export function worstVerdict(verdicts) {
  return verdicts.reduce((worst, v) => (VERDICT_RANK[v] > VERDICT_RANK[worst] ? v : worst), VERDICT.PASS);
}

// Overall { status, verdict } for a job row, or null while any requested scan is still in progress.
export function finalizeJob(job) {
  const scans = job.scanTypes.map((type) => {
    const prefix = SCAN_FIELD_PREFIX[type];
    return { status: job[`${prefix}Status`], verdict: job[`${prefix}Verdict`] };
  });

  if (!scans.every((s) => isTerminal(s.status))) return null;

  const statuses = scans.map((s) => s.status);
  if (statuses.includes(STATUS.ERROR)) return { status: STATUS.ERROR, verdict: null };
  if (statuses.includes(STATUS.TIMED_OUT)) return { status: STATUS.TIMED_OUT, verdict: null };
  return { status: STATUS.COMPLETED, verdict: worstVerdict(scans.map((s) => s.verdict)) };
}

// GitHub commit status state for a job's overall status and verdict.
export function toGithubState(status, verdict) {
  if (status === STATUS.COMPLETED) return verdict === VERDICT.FAIL ? 'failure' : 'success';
  if (status === STATUS.ERROR || status === STATUS.TIMED_OUT) return 'error';
  return 'pending';
}
