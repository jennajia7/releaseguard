# Seeded vulnerable sample

`vulnerable.js` is the course-provided `sast/backend/test-vulnerable.js`
([aanchan/cs6620](https://github.com/aanchan/cs6620) @ 9df1cf6), copied unchanged. It is the fixed input for the
SAST acceptance targets: **100% of seeded vulnerability categories detected** and **< 10 s scan time**.

Expected result (checked by `workers/sast/test/scan.test.js`): verdict `FAIL`, `HIGH: 25, MEDIUM: 9, LOW: 2`,
all 11 categories present, nothing suppressed by ReleaseGuard's false-positive filters.

| Category | Severity | Findings |
|---|---|---|
| HARDCODED_SECRET | HIGH | 7 |
| SQL_INJECTION | HIGH | 2 |
| NOSQL_INJECTION | HIGH | 3 |
| XSS | HIGH | 5 |
| PATH_TRAVERSAL | HIGH | 4 |
| INSECURE_FUNCTION | HIGH | 4 |
| HARDCODED_IP | MEDIUM | 2 |
| INSECURE_RANDOM | MEDIUM | 3 |
| WEAK_CRYPTO | MEDIUM | 2 |
| SENSITIVE_DATA_LOG | MEDIUM | 2 |
| SECURITY_TODO | LOW | 2 |

Run it with `make scan-fixture`.
