# Scan workers

Fargate containers started by the dispatcher, one task per scan. Contracts:
`docs/contracts/sqs-message.md` (inputs) and `docs/contracts/report-schema.md` (output).

| Worker | Tool | Status |
|---|---|---|
| `sast/` | Course-provided `scanner.js` (`sast/vendor/`, unchanged) + ReleaseGuard extensions (`sast/src/`) | Deployed and tested end to end |
| `pentest/` | Should use the course-provided `tester.js` (decision 008); current stub is ZAP-based | TODO |

## SAST worker

1. Moves the scan `DISPATCHED → RUNNING` (exits quietly if another task already took it).
2. Downloads `SOURCE_KEY` from S3 (limit 50 MB) and unzips it with Info-ZIP, which blocks zip-slip paths.
3. Runs `scanDirectory()` from the provided scanner, applies `.releaseguardignore` and the false-positive
   filters, builds the report and verdict.
4. Writes `reports/<jobId>/sast.json` and `sast-raw.json`, then moves the scan to `COMPLETED`.
5. On any failure moves it to `ERROR` with `SOURCE_MISSING` or `SCANNER_ERROR`; a crash is caught by the
   `taskStateChange` Lambda instead.

```bash
make scan-fixture     # local scan of fixtures/vulnerable-sample, no AWS or Docker
make push-sast        # build for linux/amd64 and push to this environment's ECR
```

Repositories scanned by ReleaseGuard can add a `.releaseguardignore` at their root: one path prefix per line,
`#` for comments.
