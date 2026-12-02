// Approved pentest targets come from config/approved-targets.json, injected by Terraform as APPROVED_TARGETS.

export function parseApprovedTargets(json = process.env.APPROVED_TARGETS ?? '[]') {
  return JSON.parse(json);
}

export function findApprovedTarget(targetId, targets = parseApprovedTargets()) {
  return targets.find((t) => t.id === targetId) ?? null;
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
