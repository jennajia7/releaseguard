"""Normalized report format shared by all workers. See docs/contracts/report-schema.md.

Keep the vocabulary in sync with backend/src/shared/constants.js.
"""

from collections import Counter
from urllib.parse import urlparse

SEVERITIES = ("HIGH", "MEDIUM", "LOW", "INFO")

SEMGREP_SEVERITY = {"ERROR": "HIGH", "WARNING": "MEDIUM", "INFO": "LOW"}
ZAP_RISKCODE = {"3": "HIGH", "2": "MEDIUM", "1": "LOW", "0": "INFO"}


def count_findings(findings):
    counts = Counter(f["severity"] for f in findings)
    return {s: counts.get(s, 0) for s in SEVERITIES}


def compute_verdict(counts, fail_on="HIGH"):
    """FAIL at or above the threshold, WARNING for MEDIUM below it, PASS otherwise."""
    failing = SEVERITIES[: SEVERITIES.index(fail_on) + 1]
    if any(counts[s] for s in failing):
        return "FAIL"
    if counts["MEDIUM"]:
        return "WARNING"
    return "PASS"


def normalize_semgrep(raw):
    return [
        {
            # Semgrep prefixes ids with the rules directory path, e.g. "rules.python-eval".
            "ruleId": r["check_id"].rsplit(".", 1)[-1],
            "severity": SEMGREP_SEVERITY.get(r["extra"].get("severity"), "LOW"),
            "title": r["extra"].get("message", r["check_id"]),
            "location": f'{r["path"]}:{r["start"]["line"]}',
        }
        for r in raw.get("results", [])
    ]


def normalize_zap(raw):
    findings = []
    for site in raw.get("site", []):
        for alert in site.get("alerts", []):
            instances = alert.get("instances") or [{}]
            findings.append(
                {
                    "ruleId": f'zap-{alert.get("pluginid", "unknown")}',
                    "severity": ZAP_RISKCODE.get(str(alert.get("riskcode")), "INFO"),
                    "title": alert.get("name", "ZAP alert"),
                    "location": instances[0].get("uri"),
                }
            )
    return findings


def build_report(*, job_id, scan_type, tool, tool_version, findings, started_at, finished_at, fail_on="HIGH", **context):
    counts = count_findings(findings)
    return {
        "jobId": job_id,
        "scanType": scan_type,
        "tool": tool,
        "toolVersion": tool_version,
        "repoId": context.get("repo_id"),
        "commitSha": context.get("commit_sha"),
        "targetId": context.get("target_id"),
        "startedAt": started_at.isoformat().replace("+00:00", "Z"),
        "finishedAt": finished_at.isoformat().replace("+00:00", "Z"),
        "durationMs": int((finished_at - started_at).total_seconds() * 1000),
        "verdict": compute_verdict(counts, fail_on),
        "counts": counts,
        "findings": findings,
    }


def is_url_in_scope(url, target):
    """Only https URLs on the approved target's host. Mirrors backend/src/shared/targets.js."""
    parsed = urlparse(url)
    return parsed.scheme == "https" and parsed.netloc == urlparse(target["baseUrl"]).netloc
