# ReleaseGuard — Pentest slice progress (Yiyun)

Last updated: 2026-11-18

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

Verified on Fargate: `demo-api-user` scanned (4 FAIL, 1 WARNING, 1 PASS, report in S3); `evil-site` rejected (exit 2).

## When you come back

1. Start the Learner Lab, copy **AWS Details → AWS CLI**, paste over `[default]` in `~/.aws/credentials`.
2. Check: `aws sts get-caller-identity`
3. Confirm the SNS email (AWS Notifications → "Confirm subscription") if not done yet.
4. Test the alert: `scripts/run-pentest.sh demo-api-user` → an email should arrive within a few minutes.

## Still to do for Milestone 1

- [x] Confirm the alert email arrives (job-20261118-171811: alert_sent, 4 FAIL / 1 WARNING)
- [ ] React dashboard on S3 + CloudFront (dropdown, polling, sample job JSON)
- [ ] Rehearse and record the video (`Jia_Yiyun_VideoMilestone.mp4`)
