# Controlled test API: expected pentest findings

The **only** pentest targets. Code: [`targets/test-api`](../../targets/test-api)
(the course-provided vulnerable API; ReleaseGuard only split `listen()` into `local.js` and added `lambda.js`).
Deployed per environment by `infra/modules/target` (Lambda + HTTP API); its URL replaces the
`"terraform:test_api"` placeholder in `config/approved-targets.json`. Two approved ids scan two endpoints of it:

| Approved id | Scanned endpoint |
|---|---|
| `team-test-api` | `GET /api/users` |
| `team-test-api-user` | `GET /api/user?id=1` (was `demo-api-user` in the milestone 1 setup) |

### `team-test-api`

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
### `team-test-api-user`

| Check | Tester result | Normalized severity |
|---|---|---|
| `AUTH_MISSING` | WARNING | MEDIUM |
| `SQL_INJECTION` | FAIL (SQL error leaked for `id='`) | HIGH |
| `NOSQL_INJECTION` | PASS | none |
| `RATE_LIMITING` | FAIL | MEDIUM |
| `SECURITY_HEADERS` | FAIL | MEDIUM |
| `SENSITIVE_DATA_EXPOSURE` | FAIL | HIGH |

Expected report: `verdict = FAIL`, `counts = { HIGH: 2, MEDIUM: 3, LOW: 0, INFO: 0 }` (matches the milestone 1 run:
4 FAIL, 1 WARNING, 1 PASS).

Reproduce with `make pentest-local` (no AWS) or `scripts/demo-pentest.sh` (deployed stack).
