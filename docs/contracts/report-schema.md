# Report format

Every worker writes one normalized report to `reports/<jobId>/<scan>.json` (`sast.json` or `pentest.json`),
validated by [report.schema.json](report.schema.json). The scanner's own output goes next to it as
`<scan>-raw.json` (and optionally `<scan>.html`).

```json
{
  "jobId": "j_01JD...",
  "scanType": "SAST",
  "tool": "semgrep",
  "toolVersion": "1.x",
  "repoId": "team/api",
  "commitSha": "a1b2c3...",
  "targetId": null,
  "startedAt": "2026-11-20T10:00:00Z",
  "finishedAt": "2026-11-20T10:00:04Z",
  "durationMs": 4200,
  "verdict": "FAIL",
  "counts": { "HIGH": 2, "MEDIUM": 1, "LOW": 0, "INFO": 3 },
  "findings": [
    { "ruleId": "python-eval", "severity": "HIGH", "title": "Use of eval()", "location": "app.py:12" }
  ]
}
```

## Severity mapping

| ReleaseGuard | Semgrep `extra.severity` | ZAP `riskcode` |
|---|---|---|
| `HIGH` | `ERROR` | `3` (High) |
| `MEDIUM` | `WARNING` | `2` (Medium) |
| `LOW` | `INFO` | `1` (Low) |
| `INFO` | | `0` (Informational) |

## Verdict rule

With the default threshold `FAIL_ON=HIGH`:

- `FAIL` if `HIGH ≥ 1`
- `WARNING` if `HIGH = 0` and `MEDIUM ≥ 1`
- `PASS` otherwise

`FAIL_ON=MEDIUM` makes medium findings fail as well. Only `FAIL` blocks a merge; pentest `FAIL` and `WARNING`
send an email alert.

Workers decide the verdict from the parsed findings, **never from the scanner's exit code**, so a scanner crash
is reported as `ERROR` (`SCANNER_ERROR`), not as a finding.
