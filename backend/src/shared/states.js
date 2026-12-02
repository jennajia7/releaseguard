import { STATUS, TERMINAL_STATUSES } from './constants.js';

// Status only moves forward. Any non-terminal state may jump to ERROR or TIMED_OUT.
const NEXT = Object.freeze({
  [STATUS.QUEUED]: [STATUS.DISPATCHED],
  [STATUS.DISPATCHED]: [STATUS.RUNNING],
  [STATUS.RUNNING]: [STATUS.COMPLETED],
});

export function isTerminal(status) {
  return TERMINAL_STATUSES.includes(status);
}

export function canTransition(from, to) {
  if (isTerminal(from)) return false;
  if (to === STATUS.ERROR || to === STATUS.TIMED_OUT) return true;
  return (NEXT[from] ?? []).includes(to);
}

// Statuses a scan must currently be in for a write that moves it to `to`.
// Use these in DynamoDB ConditionExpressions so stale or duplicate events are rejected.
export function allowedPreviousStatuses(to) {
  return Object.values(STATUS).filter((from) => canTransition(from, to));
}
