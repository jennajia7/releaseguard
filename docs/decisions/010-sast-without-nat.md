# 010: SAST-only environments run without a NAT gateway

**Context.** The network design (progress update, slide 4) puts one NAT gateway in front of the private Fargate
workers. In the SAST flow the worker only talks to S3, DynamoDB, ECR and CloudWatch Logs; the GitHub commit
status is posted by the finalizer Lambda, which runs outside the VPC. Only the pentest worker needs the internet
(to reach the approved test API).

**Decision.** Two switches in `infra/`:
- `enable_nat` (default `true`): the slide-4 design, needed once the pentest worker runs.
- `enable_interface_endpoints` (default `false`): interface endpoints for `ecr.api`, `ecr.dkr` and `logs` in one
  private subnet, so workers pull images and ship logs with no NAT.

For SAST-only work we use `enable_nat = false`, `enable_interface_endpoints = true`. Workers keep no public IP,
and the private route table has only the local route plus the S3 and DynamoDB gateway endpoints.

**Reason.** The SAST worker unpacks and scans untrusted uploaded code; with no internet route nothing it runs can
reach outside AWS. Three endpoints in one AZ cost about $0.03/hour against about $0.045/hour plus data for the NAT.

**Trade-offs.** Endpoints in one AZ: tasks in the other subnet cross AZs to reach them, and an outage of that AZ
breaks image pulls. Right after the endpoints are created their private DNS takes a few minutes to settle; the
first task pulled for 3.5 minutes, later pulls took about 5 seconds (measured 2026-11-18).
