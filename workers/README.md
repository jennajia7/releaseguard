# Scan workers

Fargate containers started by the dispatcher, one task per scan. Contracts:
`docs/contracts/sqs-message.md` (inputs) and `docs/contracts/report-schema.md` (output).

| Worker | Tool | Status |
|---|---|---|
| `sast/` | Course-provided `scanner.js` (`sast/vendor/`, unchanged) + ReleaseGuard extensions (`sast/src/`) | Deployed and tested end to end |
| `pentest/` | Course-provided `tester.js` (`pentest/vendor/`, redirects disabled) + ReleaseGuard worker (`pentest/src/`) | Deployed and tested end to end (decision 011) |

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

## Pentest worker

1. Moves the scan `DISPATCHED → RUNNING`.
2. Looks `TARGET_ID` up in `APPROVED_TARGETS` again (the API checked first) and requires the scan URL
   (`baseUrl` + `scanPath`) to be https on the target's own host; otherwise `ERROR` / `TARGET_NOT_APPROVED`
   before any request is sent.
3. Runs the provided tester's six checks with a time limit of `MAX_SCAN_MINUTES - 1`. The tester never follows
   redirects, so a target cannot bounce it to another host.
4. Normalizes the results (`FAIL` keeps the check's severity, `WARNING` is capped at `MEDIUM`, an errored check is
   `INFO`), writes `reports/<jobId>/pentest.json` and `pentest-raw.json`, moves the scan to `COMPLETED`.
5. If every check errored the target was unreachable: `ERROR` / `SCANNER_ERROR`, never a `PASS`.

```bash
make pentest-local    # start the test API on localhost and scan it, no AWS or Docker
make push-pentest     # build for linux/amd64 and push to this environment's ECR
scripts/demo-pentest.sh   # POST /scans PENTEST on a deployed stack and follow the job
```

Repositories scanned by ReleaseGuard can add a `.releaseguardignore` at their root: one path prefix per line,
`#` for comments.
