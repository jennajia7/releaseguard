// Normalized report format shared by all workers. See docs/contracts/report-schema.md.

export const SEVERITIES = Object.freeze(['HIGH', 'MEDIUM', 'LOW', 'INFO']);

export function countFindings(findings) {
  const counts = Object.fromEntries(SEVERITIES.map((s) => [s, 0]));
  for (const f of findings) counts[f.severity] += 1;
  return counts;
}

// FAIL at or above the threshold, WARNING for MEDIUM below it, PASS otherwise.
export function computeVerdict(counts, failOn = 'HIGH') {
  const failing = SEVERITIES.slice(0, SEVERITIES.indexOf(failOn) + 1);
  if (failing.some((s) => counts[s] > 0)) return 'FAIL';
  if (counts.MEDIUM > 0) return 'WARNING';
  return 'PASS';
}

export function buildReport({ jobId, scanType, tool, toolVersion, findings, startedAt, finishedAt, failOn = 'HIGH', repoId = null, commitSha = null, targetId = null }) {
  const counts = countFindings(findings);
  return {
    jobId,
    scanType,
    tool,
    toolVersion,
    repoId,
    commitSha,
    targetId,
    startedAt: startedAt.toISOString(),
    finishedAt: finishedAt.toISOString(),
    durationMs: finishedAt - startedAt,
    verdict: computeVerdict(counts, failOn),
    counts,
    findings,
  };
}
