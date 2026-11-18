# ReleaseGuard

A cloud security checkpoint: **is this update ready to launch?**

ReleaseGuard runs SAST (Semgrep) and API pentest (OWASP ZAP) scans on every code change, stores the reports, and
reports a pass/fail status back to the exact GitHub commit under review. Branch protection then blocks merges
when a scan fails or errors.

CS6620 project. Team: Yiyun Jia, Yuxi Chen, Yang Zhang.

## Architecture

```
React (S3 + CloudFront) ──► API Gateway + Lambda ──► DynamoDB (job row)
GitHub Actions ───────────►        │                     │
                                   ▼                     │ stream
                                 SQS ──► Dispatcher λ ──► ECS RunTask
                                  │                        │
                                 DLQ ──► DLQ handler λ     ▼
                                                  Fargate workers (private subnets)
                                                  SAST: Semgrep   Pentest: ZAP
                                                           │
                                          reports ──► S3   status ──► DynamoDB
                                                                         │ stream
                                   Finalizer λ ◄─────────────────────────┘
                                    ├─► GitHub Commit Status API (pending/success/failure/error)
                                    └─► SNS email (pentest FAIL/WARNING)
```

More detail: [docs/architecture.md](docs/architecture.md). Decisions and their reasons: [docs/decisions/](docs/decisions/).

## Repository layout

| Path | What lives there | Owner |
|---|---|---|
| `infra/` | Terraform: network, data, queue, compute (+ `bootstrap/` for the state bucket) | Yiyun |
| `backend/` | Lambda handlers (Node.js) and shared job logic | Yang, Chelsea |
| `workers/` | Fargate scanner containers (Python wrappers around Semgrep and ZAP) | Shared |
| `frontend/` | React dashboard | Chelsea |
| `fixtures/` | Seeded vulnerable code and the approved test API | Shared |
| `config/` | Approved pentest targets (single source for backend and workers) | Yiyun |
| `docs/contracts/` | API, job schema, report schema, SQS message: **read before coding** | Everyone |
| `docs/backlog.md` | Task list by milestone (source for GitHub Issues) | Everyone |

## Getting started

Prerequisites: Terraform ≥ 1.10, Node.js ≥ 22, Python ≥ 3.12, Docker, AWS CLI with Learner Lab credentials.

```bash
make test            # backend + worker unit tests
make tf-check        # terraform fmt + validate (no AWS calls)
```

Deploying to your own Learner Lab account (personal sandbox):

```bash
# 1. once per account: create the Terraform state bucket
cd infra/bootstrap && terraform init && terraform apply

# 2. configure your environment
cd ..
cp backend.hcl.example backend.hcl            # put your state bucket name in it
cp terraform.tfvars.example terraform.tfvars  # set name_prefix, e.g. releaseguard-yang
terraform init -backend-config=backend.hcl
terraform apply

# 3. when you stop working (the NAT gateway bills hourly)
terraform destroy
```

Only the main-environment owner applies to the main (demo) account. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Main environment

| Value | |
|---|---|
| AWS account owner | TBD |
| API URL | TBD (`terraform output`) |
| Dashboard URL | TBD |

## How we work

Tasks are GitHub Issues on the project board, code reaches `main` only through reviewed pull requests, and
decisions go in `docs/decisions/`. Details: [CONTRIBUTING.md](CONTRIBUTING.md).

## Credits

Patterns adapted from (MIT-0):
[aws-samples/asynchronous-event-processing-api-gateway-sqs-cdk](https://github.com/aws-samples/asynchronous-event-processing-api-gateway-sqs-cdk),
[aws-ia/ecs-blueprints](https://github.com/aws-ia/ecs-blueprints),
[aws-samples/aws-tf-prowler-fargate](https://github.com/aws-samples/aws-tf-prowler-fargate).
