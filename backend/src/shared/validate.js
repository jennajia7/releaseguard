import { SCAN_TYPES } from './constants.js';
import { findApprovedTarget } from './targets.js';

const SHA_PATTERN = /^[0-9a-f]{40}$/;
const REQUEST_TYPES = { ...SCAN_TYPES, BOTH: 'BOTH' };

// Validates a POST /scans body. Returns { errors: [] , scanTypes } so callers can return 400 with every problem.
export function validateScanRequest(body, targets) {
  const errors = [];
  if (!body || typeof body !== 'object') return { errors: ['body must be a JSON object'], scanTypes: [] };

  const { scanType, repoId, commitSha, sourceKey, targetId } = body;
  if (!Object.values(REQUEST_TYPES).includes(scanType)) errors.push('scanType must be SAST, PENTEST or BOTH');
  if (typeof repoId !== 'string' || repoId.length === 0) errors.push('repoId is required');
  if (commitSha !== undefined && !SHA_PATTERN.test(commitSha)) errors.push('commitSha must be a full 40-character SHA');

  const scanTypes = scanType === REQUEST_TYPES.BOTH ? [SCAN_TYPES.SAST, SCAN_TYPES.PENTEST] : [scanType];

  if (scanTypes.includes(SCAN_TYPES.SAST) && (typeof sourceKey !== 'string' || !sourceKey.startsWith('source/'))) {
    errors.push('sourceKey is required for SAST and must start with source/');
  }
  if (scanTypes.includes(SCAN_TYPES.PENTEST) && !findApprovedTarget(targetId, targets)) {
    errors.push('targetId is not an approved target');
  }

  return { errors, scanTypes: errors.length ? [] : scanTypes };
}
