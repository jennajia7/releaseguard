# Architecture

## Components

| Component | AWS service | Code |
|---|---|---|
| Dashboard | Private S3 + site Lambda behind an HTTP API (no CloudFront in Learner Lab, decision 012) | `dashboard/`, `backend/src/handlers/dashboardSite.js` |
| Pentest target | Lambda + HTTP API | `targets/test-api`, `infra/modules/target` |
| HTTP API | API Gateway + Lambda | `backend/src/handlers/{createScan,getScan,listScans,getReport,createUpload,listTargets}.js` |
| Scan queue | SQS + DLQ | `infra/modules/queue` |
| Dispatcher | Lambda (SQS trigger) | `backend/src/handlers/dispatcher.js` |
| DLQ handler | Lambda (DLQ trigger) | `backend/src/handlers/dlqHandler.js` |
| Workers | ECS Fargate, private subnets | `workers/sast`, `workers/pentest` |
| Job store | DynamoDB + stream | `infra/modules/data` |
| Reports and source | S3 | `infra/modules/data` |
| Finalizer + GitHub status | Lambda (DynamoDB stream) | `backend/src/handlers/finalizer.js` |
| Crash detector | Lambda (EventBridge ECS task state change) | `backend/src/handlers/taskStateChange.js` |
| Timeout sweeper | Lambda (EventBridge schedule) | `backend/src/handlers/sweeper.js` |
| Alerts | SNS email | `backend/src/handlers/finalizer.js` |
| Logs and metrics | CloudWatch | everywhere, structured JSON with `jobId` |

## Scan flow

1. Dashboard or GitHub Actions uploads a source zip via a presigned URL (`POST /uploads`).
2. `POST /scans` validates the request, writes the job row (`QUEUED`), sends one SQS message per scan type,
   and (if `commitSha` is set) the finalizer posts GitHub `pending`.
3. Dispatcher receives a message, calls ECS RunTask, sets the scan `DISPATCHED`.
4. Worker sets `RUNNING`, scans, writes `reports/<jobId>/<scan>.json` to S3, sets `COMPLETED` with verdict
   and counts.
5. Finalizer sees all requested scans terminal, sets overall `status`/`verdict`/`finalizedAt`, posts the GitHub
   status, and emails on pentest `FAIL`/`WARNING`.
6. Dashboard polls `GET /scans/{jobId}` and opens reports with presigned URLs.

Failure paths: RunTask keeps failing → DLQ → `ERROR`/`RUNTASK_FAILED`. Worker exits non-zero while `RUNNING` →
`ERROR`/`WORKER_CRASHED`. Scan exceeds `MAX_SCAN_MINUTES` → `TIMED_OUT`.

## Network

| | CIDR | Route |
|---|---|---|
| VPC | `10.0.0.0/16` | |
| Public subnet A | `10.0.0.0/24` | `0.0.0.0/0 → IGW`, hosts the NAT gateway |
| Private subnet A / B | `10.0.10.0/24`, `10.0.11.0/24` | `0.0.0.0/0 → NAT`, or no default route with interface endpoints |

Workers have no public IP. Their security group has no inbound rules and allows outbound TCP 443 only.
S3 and DynamoDB are reached through gateway endpoints. ECR and CloudWatch Logs are reached either through the
NAT gateway (`enable_nat`, the default and the design for pentest) or, in SAST-only environments, through
interface endpoints with no internet route at all (`enable_interface_endpoints`, decision 010).
One NAT gateway keeps cost down; if its AZ fails, workers lose NAT-dependent access.

## Metrics

End-to-end latency = `finalizedAt − createdAt`, split into queue wait (`DispatchedAt − createdAt`), Fargate
startup (`StartedAt − DispatchedAt`), and scan time (`FinishedAt − StartedAt`).

## Monitoring

`infra/modules/monitoring` builds one CloudWatch dashboard (`<name_prefix>-pipeline`, URL in
`terraform output monitoring_dashboard_url`) from metrics and logs the other modules already produce:
scan queue and DLQ depth, Fargate task count and CPU/memory (Container Insights), end-to-end latency
(the `EndToEndLatency` EMF metric), Lambda errors and invocations, and Logs Insights tables of recent errors and
worker activity.

Alarms: DLQ not empty, oldest queued scan older than 10 minutes, any Lambda error, any worker error
(a metric filter on worker logs matching `level = "error"` or `event = "ERROR"`). They notify
`alarm_topic_arn` once the notify module provides an SNS topic; until then they only change state in the console.
