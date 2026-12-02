# Controlled test API: expected pentest findings

The **only** pentest target (approved id `team-test-api`). Code: [`targets/test-api`](../../targets/test-api)
(the course-provided vulnerable API; ReleaseGuard only split `listen()` into `local.js` and added `lambda.js`).
Deployed per environment by `infra/modules/target` (Lambda + HTTP API); its URL replaces the
`"terraform:test_api"` placeholder in `config/approved-targets.json`. Scanned endpoint: `GET /api/users`.

Ground truth for the provided tester (measured 2026-12-02, local and on AWS, identical):

| Check | Tester result | Normalized severity |
|---|---|---|
| `AUTH_MISSING` | WARNING | MEDIUM |
| `SQL_INJECTION` | PASS | none |
| `NOSQL_INJECTION` | PASS | none |
| `RATE_LIMITING` | FAIL | MEDIUM |
| `SECURITY_HEADERS` | FAIL (6 missing or leaking headers) | MEDIUM |
| `SENSITIVE_DATA_EXPOSURE` | FAIL (passwords and emails in the response) | HIGH |

Expected report: `verdict = FAIL`, `counts = { HIGH: 1, MEDIUM: 3, LOW: 0, INFO: 0 }`, about 1 second.
Reproduce with `make pentest-local` (no AWS) or `scripts/demo-pentest.sh` (deployed stack).
