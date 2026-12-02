# ReleaseGuard

A cloud security checkpoint: **is this update ready to launch?**

ReleaseGuard runs the course-provided SAST scanner and API pentest tester on every code change, stores the reports, and
reports a pass/fail status back to the exact GitHub commit under review. Branch protection then blocks merges
when a scan fails or errors.

CS6620 project. Team: Yiyun Jia, Yuxi Chen, Yang Zhang.

## Architecture

```
React (private S3 ◄ site λ) ─► API Gateway + Lambda ──► DynamoDB (job row)
GitHub Actions ─► S3 upload ─► sourceUploaded λ ─────────┤
                                   ▼                     │ stream
                                 SQS ──► Dispatcher λ ──► ECS RunTask
                                  │                        │
                                 DLQ ──► DLQ handler λ     ▼
                                                  Fargate workers (private subnets)
                                                  SAST: provided scanner   Pentest: provided tester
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
| `workers/` | Fargate scanner containers; SAST runs the course-provided scanner | Shared |
| `dashboard/` | React dashboard (served by `infra/modules/site`, decision 012) | Chelsea |
| `targets/` | The controlled test API, the only pentest target (`infra/modules/target`) | Shared |
| `fixtures/` | Seeded vulnerable code and the approved test API | Shared |
| `config/` | Approved pentest targets (single source for backend and workers) | Yiyun |
| `docs/contracts/` | API, job schema, report schema, SQS message: **read before coding** | Everyone |
| `docs/backlog.md` | Task list by milestone (source for GitHub Issues) | Everyone |

## Getting started

Prerequisites: Terraform ≥ 1.10, Node.js ≥ 22, Python ≥ 3.12, Docker, AWS CLI with Learner Lab credentials.

```bash
(cd backend && npm ci) && (cd workers/sast && npm ci) && (cd workers/pentest && npm ci)
make test            # backend + worker unit tests
make tf-check        # terraform fmt + validate (needs AWS credentials to configure the provider)
make scan-fixture    # run the SAST scanner on the seeded fixture
make pentest-local   # run the pentest tester against the test API on localhost
```

**Learner Lab credentials.** Put the "AWS CLI" block from the lab page in `~/.aws/credentials` under a profile
(e.g. `[learnerlab]`) and use it for every AWS and Terraform command. Exported `AWS_ACCESS_KEY_ID` /
`AWS_SECRET_ACCESS_KEY` variables override profiles, so clear them first:

```bash
unset AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY AWS_SESSION_TOKEN
export AWS_PROFILE=learnerlab AWS_REGION=us-east-1
aws sts get-caller-identity   # must show your Learner Lab account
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
(cd .. && make build-lambdas)                 # dependencies for the Lambda zips (backend, test API)
terraform apply

# 3. build and push both worker images (first deploy and after worker changes)
cd .. && make push-workers

# 4. check both flows end to end (wait ~2 minutes after the first apply for the API key to propagate)
(cd fixtures/vulnerable-sample && zip -qr /tmp/sample.zip .) && scripts/demo-scan.sh /tmp/sample.zip
scripts/demo-pentest.sh                      # expect verdict FAIL, HIGH 1 / MEDIUM 3
scripts/deploy-dashboard.sh                  # build and upload the dashboard; prints its URL

# 5. GitHub commit statuses (optional): store a fine-grained token with "Commit statuses: Read and write"
aws secretsmanager create-secret --name releaseguard-yourname/github-token --secret-string "$(pbpaste)"
#    then set github_token_secret_name = "releaseguard-yourname/github-token" in terraform.tfvars and apply,
#    and in the scanned GitHub repo set variable RELEASEGUARD_API_URL (terraform output api_url)
#    and secret RELEASEGUARD_API_KEY (terraform output -raw ci_api_key).

# 6. when you stop working (the NAT gateway and interface endpoints bill hourly)
terraform -chdir=infra destroy
```

Pentest needs `enable_nat = true` so the worker can reach the test API; with `enable_interface_endpoints = true`
the SAST worker still cannot reach the internet (decision 011). A SAST-only environment can turn the NAT off
(decision 010); pentest scans then end in `ERROR` / `SCANNER_ERROR`.

Buckets are created through the AWS CLI (`infra/modules/cli-bucket`) because Learner Lab blocks an S3 call the
`aws_s3_bucket` resource needs (decision 005).

Only the main-environment owner applies to the main (demo) account. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Main environment

| Value | |
|---|---|
| AWS account owner | TBD |
| API URL | TBD (`terraform output`) |
| Dashboard URL | TBD (`terraform output dashboard_url`) |

## How we work

Tasks are GitHub Issues on the project board, code reaches `main` only through reviewed pull requests, and
decisions go in `docs/decisions/`. Details: [CONTRIBUTING.md](CONTRIBUTING.md).

## Credits

The SAST scanner and its test file come from the course repository
[aanchan/cs6620](https://github.com/aanchan/cs6620) (`workers/sast/vendor/`, `fixtures/vulnerable-sample/`).

Patterns adapted from (MIT-0):
[aws-samples/asynchronous-event-processing-api-gateway-sqs-cdk](https://github.com/aws-samples/asynchronous-event-processing-api-gateway-sqs-cdk),
[aws-ia/ecs-blueprints](https://github.com/aws-ia/ecs-blueprints),
[aws-samples/aws-tf-prowler-fargate](https://github.com/aws-samples/aws-tf-prowler-fargate).
