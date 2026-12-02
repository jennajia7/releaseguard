# Job schema (DynamoDB `jobs` table)

One row per submitted scan request. A "Both" request is **one row** with two scan sections
(see [decision 004](../decisions/004-both-is-one-row.md)).

## Keys

| Index | Partition key | Sort key | Used for |
|---|---|---|---|
| Table | `jobId` | | Job detail |
| GSI `repo-history` | `repoId` | `createdAt` | Repository history |
| GSI `commit-history` | `commitSha` | `repoId` | All jobs for a commit |

## Fields

| Field | Type | Example | Written by |
|---|---|---|---|
| `jobId` | S | `j_01JD...` | API |
| `repoId` | S | `team/api` (`web` for dashboard uploads without a repo) | API |
| `commitSha` | S | full 40-char SHA, or absent for web scans | API |
| `scanTypes` | L | `["SAST","PENTEST"]` | API |
| `sourceKey` | S | `source/j_01JD.../source.zip` | API |
| `targetId` | S | `team-test-api` | API |
| `status` | S | overall status, see below | API, finalizer |
| `verdict` | S | overall verdict, set only when `status = COMPLETED` | finalizer |
| `sastStatus` / `pentestStatus` | S | per-scan status | dispatcher, worker, error handlers |
| `sastVerdict` / `pentestVerdict` | S | per-scan verdict | worker |
| `sastReportKey` / `pentestReportKey` | S | `reports/<jobId>/sast.json` | worker |
| `sastCounts` / `pentestCounts` | M | `{HIGH: 2, MEDIUM: 1, LOW: 0, INFO: 3}` | worker |
| `<scan>TaskArn` | S | ECS task ARN | dispatcher |
| `trigger` | S | `github` or `web` | API, sourceUploaded |
| `errorReason` | S | see below | whoever sets `ERROR` |
| `errorMessage` | S | first 500 chars of the error | whoever sets `ERROR` |
| `createdAt` | S | ISO 8601 UTC | API |
| `<scan>DispatchedAt`, `<scan>StartedAt`, `<scan>FinishedAt` | S | ISO 8601 UTC | dispatcher, worker |
| `finalizedAt` | S | ISO 8601 UTC (end of end-to-end latency) | finalizer |

## Status (did the system work?)

```
QUEUED → DISPATCHED → RUNNING → COMPLETED | ERROR | TIMED_OUT
```

- States only move forward. Every write uses a `ConditionExpression` so a late or duplicate message can never
  move a finished scan back. The allowed transitions are in `backend/src/shared/states.js`.
- `COMPLETED`, `ERROR`, `TIMED_OUT` are terminal.

## Verdict (what did the scan find?)

`PASS | WARNING | FAIL`, using the rule in [report-schema.md](report-schema.md#verdict-rule).

## Overall result (finalizer)

The finalizer runs on the DynamoDB stream. When every scan in `scanTypes` is terminal it sets, with a condition
that `status` is not already terminal:

- `status`: `ERROR` if any scan is `ERROR`, else `TIMED_OUT` if any is `TIMED_OUT`, else `COMPLETED`.
- `verdict`: worst of the scan verdicts (`FAIL` > `WARNING` > `PASS`), only when `COMPLETED`.

## Error reasons

`RUNTASK_FAILED`, `WORKER_CRASHED`, `TARGET_NOT_APPROVED`, `SCANNER_ERROR`, `SOURCE_MISSING`.

## GitHub commit status (context `releaseguard/scan`)

| Job | GitHub state |
|---|---|
| `QUEUED` / `DISPATCHED` / `RUNNING` | `pending` |
| `COMPLETED` + `PASS` or `WARNING` | `success` |
| `COMPLETED` + `FAIL` | `failure` |
| `ERROR` / `TIMED_OUT` | `error` |
