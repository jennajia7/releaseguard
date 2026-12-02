# 007: Semgrep and ZAP, verdict from findings

**Context.** We need one SAST tool and one API pentest tool that run in containers.

**Decision.**
- SAST: Semgrep with rules baked into the image (`workers/sast/rules/`), no registry download at scan time.
- Pentest: ZAP `zap-api-scan.py` against the approved test API's OpenAPI spec, with a maximum duration.
- Both normalize to `docs/contracts/report.schema.json`. The verdict comes from parsed findings, never the
  scanner exit code.

**Reason.** Semgrep supports many languages; local rules make results deterministic (100% detection target)
and fast (< 10 s target). Reading findings instead of exit codes separates "found issues" from "crashed".
