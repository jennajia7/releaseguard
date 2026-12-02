# ReleaseGuard — Pentest slice progress (Yiyun)

> **Historical (milestone 1).** This slice is now part of the Terraform pipeline (decision 011): the worker is
> `workers/pentest/src/worker.js`, the target is `infra/modules/target`, and scans start with `POST /scans`
> (`scripts/demo-pentest.sh`). The dashboard is `infra/modules/site` (decision 012), deployed with
> `scripts/deploy-dashboard.sh`. The `rg-*` resources below were built by hand in one account and are not managed
> by Terraform.

Last updated: 2026-12-01

## Deployed in AWS (us-east-1, account 679661514199)

| Resource | Name |
|---|---|
| Test target API (Lambda + HTTPS API Gateway) | `rg-test-api`, https://11zb9izr68.execute-api.us-east-1.amazonaws.com |
| Approved target list (SSM) | `/rg/pentest/allowlist` (`demo-api`, `demo-api-user`) |
| Worker image (ECR) | `rg-pentest-worker:latest` = `v3-alpine-hardened` (0 scan findings; `v1-node20-slim` kept as the before: 7 CRITICAL / 32 HIGH / 23 MEDIUM / 7 LOW) |
| ECS cluster + task definition | `rg-cluster`, `rg-pentest-worker:1` |
| Worker security group | `sg-082c2ea972a6c57fe` (no inbound, outbound 443 only) |
| Reports bucket (private, encrypted) | `rg-reports-679661514199` |
| Worker logs | `/ecs/rg-pentest-worker` |
| Alert topic + Lambda | `rg-pentest-alerts`, `rg-pentest-alert` (S3 trigger on `reports/*pentest.json`) |
| Scan API (Lambda + HTTPS API Gateway) | `rg-scan-api`, https://vlypiik02a.execute-api.us-east-1.amazonaws.com (`GET /targets`, `POST /scans`, `GET /scans`, `GET /scans/{jobId}`; CORS limited to the dashboard URL) |
| Dashboard (React) | **https://xdtq0npi0b.execute-api.us-east-1.amazonaws.com**, files in private bucket `rg-dashboard-679661514199`, served by Lambda `rg-dashboard-site` |

Dashboard hosting note: the design says S3 + CloudFront, but this Learner Lab account cannot use CloudFront
(no `cloudfront:CreateDistribution` / OAC / OAI permissions). The bucket stays fully private and an HTTPS
API Gateway + Lambda serves the files instead. In a normal account, swap in CloudFront + Origin Access Control.

Redeploy after code changes: `scripts/deploy-dashboard.sh`. Local demo mode (sample data, no AWS):
`cd dashboard && npm run dev`.

Verified on Fargate: `demo-api-user` scanned (4 FAIL, 1 WARNING, 1 PASS, report in S3); `evil-site` rejected (exit 2).

## When you come back

1. Start the Learner Lab, copy **AWS Details → AWS CLI**, paste over `[default]` in `~/.aws/credentials`.
2. Check: `aws sts get-caller-identity`
3. Confirm the SNS email (AWS Notifications → "Confirm subscription") if not done yet.
4. Test the alert: `scripts/run-pentest.sh demo-api-user` → an email should arrive within a few minutes.

## Still to do for Milestone 1

- [x] Confirm the alert email arrives (job-20261118-171811: alert_sent, 4 FAIL / 1 WARNING)
- [x] Rehearse and record the video (`Jia_Yiyun_VideoMilestone.mp4`)

## Final project

- [x] React dashboard: dropdown, start scan, live status, report, history, backend allowlist check (2026-12-01)
- [ ] Switch the dashboard to Yang's job API + DynamoDB when ready (same request/response shapes)
- [ ] Optional: move the worker into the team Terraform VPC (private subnets + NAT)
- [ ] Final presentation demo (Dec 9)
