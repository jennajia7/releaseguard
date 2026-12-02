# Backlog

Source list for GitHub Issues. Owners follow the progress-slide split; reassign freely on the board.

## Milestone: Setup (now)

- [ ] Repo settings: branch protection on `main`, project board, labels, CODEOWNERS usernames (Yang)
- [ ] Confirm Learner Lab limits from decision 005 in all three accounts (all)
- [ ] Pick the main AWS account and record it in the README (all)
- [ ] Review and approve `docs/contracts/` together (all)

## Milestone: Infrastructure

- [ ] Bootstrap state bucket in the main account (Yiyun)
- [ ] Network module applied and verified: private workers, NAT, gateway endpoints (Yiyun)
- [ ] Data module: jobs table with GSIs and stream, artifacts bucket (Yiyun)
- [ ] Queue and compute modules: SQS + DLQ, ECR, ECS cluster, task definitions (Yiyun, Yang)
- [x] API module: API Gateway, API keys + usage plans, Lambda functions, permissions, CORS
- [x] Site module: private S3 + site Lambda (no CloudFront in Learner Lab, decision 012)
- [ ] Notify module: SNS topic + email subscription (Yang)

## Milestone: Web scans work end to end

- [x] SAST worker: download source, run the provided scanner, upload report, update job (Yang)
- [x] Pentest worker: re-check target, block redirects, run the provided tester, upload report, update job (decision 011)
- [x] Seeded vulnerable fixture + expected findings list (`fixtures/vulnerable-sample`, `fixtures/test-api/README.md`)
- [x] Deploy the controlled test API (`infra/modules/target`)
- [x] API handlers: targets, uploads, scans, job detail, history, commit lookup, report URL
- [x] Dispatcher Lambda
- [x] React dashboard: submit (SAST / pentest / both), job polling, history, reports

## Milestone: GitHub and failure handling

- [ ] Finalizer: overall status/verdict, GitHub commit status, SNS alert (Yang)
- [ ] GitHub token in Secrets Manager / SSM (Yang)
- [ ] Enable `releaseguard-scan.yml` and make `releaseguard/scan` a required check (Yang)
- [ ] DLQ handler, crash detector, timeout sweeper (Yang)

## Milestone: Test safety and speed

- [ ] CloudWatch dashboard, latency metrics, DLQ depth alarm (Chelsea)
- [ ] 20-run reliability test (≥ 19 finish) (all)
- [ ] Seeded detection = 100%, SAST < 10 s, report for every completed job (all)
- [ ] Alert arrives ≤ 5 min (Yang)
- [ ] Safety tests: unapproved target, out-of-scope redirect, killed worker, RunTask failure, duplicate message, timeout (all)

## Milestone: Demo

- [ ] `terraform destroy` + `apply` from scratch works; README deploy steps verified (Yiyun)
- [ ] Demo script and backup recording (all)
- [ ] Results slides with measured numbers (all)
