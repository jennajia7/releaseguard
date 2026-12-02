// Approved pentest targets come from config/approved-targets.json, injected by Terraform as APPROVED_TARGETS.
// A baseUrl of "terraform:test_api" is replaced by Terraform with the URL of the deployed test API.

export function parseApprovedTargets(json = process.env.APPROVED_TARGETS ?? '[]') {
  return JSON.parse(json);
}

export function findApprovedTarget(targetId, targets = parseApprovedTargets()) {
  if (typeof targetId !== 'string') return null;
  return targets.find((t) => t.id === targetId) ?? null;
}

// The endpoint the pentest checks are sent to: baseUrl plus the target's scanPath.
export function scanUrlFor(target) {
  return new URL(target.scanPath ?? '/', target.baseUrl).toString();
}

// True only for https URLs on the target's own host. Used to reject redirects out of scope.
export function isUrlInScope(url, target) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  return parsed.protocol === 'https:' && parsed.host === new URL(target.baseUrl).host;
}
