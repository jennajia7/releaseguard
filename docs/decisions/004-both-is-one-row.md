# 004: "Both" is one job row with two scan sections

**Context.** The SQS slide said "Both" becomes two independent jobs; the DynamoDB slide said one row with
`sastStatus` and `pentestStatus`.

**Decision.** One `jobId` and one row. Two SQS messages, each `{jobId, scanType}`. Each worker writes only its
own `sast*` / `pentest*` fields. A finalizer on the DynamoDB stream sets the overall `status` and `verdict`
once every requested scan is terminal, using a conditional write.

**Reason.** One job per user action keeps the dashboard and the GitHub status simple, and a single finalizer
avoids two workers racing to set the final result.
