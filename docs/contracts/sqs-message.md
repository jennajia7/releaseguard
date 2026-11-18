# SQS scan message

The API sends **one message per scan type** to the scan queue. A "Both" request sends two messages with the
same `jobId`.

```json
{
  "jobId": "j_01JD...",
  "scanType": "SAST",
  "sourceKey": "source/j_01JD.../source.zip",
  "targetId": null
}
```

| Field | Required for | Notes |
|---|---|---|
| `jobId` | all | Row in the `jobs` table |
| `scanType` | all | `SAST` or `PENTEST` |
| `sourceKey` | `SAST` | S3 key of the uploaded zip |
| `targetId` | `PENTEST` | An `id` from `config/approved-targets.json` |

The dispatcher passes these to the Fargate task as environment overrides `JOB_ID`, `SCAN_TYPE`, `SOURCE_KEY`,
`TARGET_ID`.

Delivery is at-least-once, so the dispatcher and workers must be idempotent: the dispatcher only starts a task
when the scan status is `QUEUED`, and workers only start when it is `DISPATCHED`.

After 3 failed receives a message moves to the dead-letter queue; the DLQ handler marks the scan
`ERROR` / `RUNTASK_FAILED`.
