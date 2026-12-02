# Decision records

One short file per team decision: **Context / Decision / Reason**. Add the next number when the team settles
something. Don't edit an accepted decision; write a new one that supersedes it.

| # | Decision |
|---|---|
| 001 | [Serverless frontend and backend instead of two EC2 instances](001-serverless-frontend-backend.md) |
| 002 | [SQS queue and dispatcher Lambda in front of Fargate](002-sqs-dispatcher.md) |
| 003 | [Separate `status` from `verdict`](003-status-vs-verdict.md) |
| 004 | ["Both" is one job row with two scan sections](004-both-is-one-row.md) |
| 005 | [Learner Lab: LabRole, one main account, per-account state](005-learner-lab-iam-and-state.md) |
| 006 | [GitHub Actions calls our API, never AWS](006-github-calls-api-not-aws.md) |
| 007 | [Semgrep and ZAP, verdict from findings](007-scanners.md) (SAST part superseded by 008, pentest part by 011) |
| 008 | [Use the course-provided SAST scanner](008-provided-sast-scanner.md) |
| 009 | [A GitHub upload triggers the SAST scan through an S3 event](009-upload-triggers-sast.md) |
| 010 | [SAST-only environments run without a NAT gateway](010-sast-without-nat.md) |
| 011 | [Course-provided pentest tester, Terraform-deployed target, per-worker egress](011-provided-pentest-tester.md) |
| 012 | [Dashboard served by a Lambda from a private bucket, API key held server side](012-dashboard-without-cloudfront.md) |
