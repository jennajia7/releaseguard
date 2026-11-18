# 002: SQS queue and dispatcher Lambda in front of Fargate

**Context.** Calling ECS RunTask directly from the API means a failed RunTask or crashed worker can lose a scan.

**Decision.** The API writes the job row and sends one SQS message per scan type. A dispatcher Lambda consumes
the queue and calls RunTask. After 3 failed receives a message goes to a DLQ and the scan is marked `ERROR`.
An ECS task-state EventBridge rule catches crashed workers, and a scheduled sweeper marks overdue scans
`TIMED_OUT`.

**Reason.** Separates accepting a request from running it, makes retries controlled, and gives web and GitHub
scans one path.
