# 006: GitHub Actions calls our API, never AWS

**Context.** OIDC needs an IAM identity provider and role, which Learner Lab blocks. Learner Lab credentials
copied into GitHub Secrets expire every few hours.

**Decision.** The workflow calls `POST /uploads` (presigned S3 URL), uploads the zip, then calls `POST /scans`,
authenticated with an API Gateway API key stored as a GitHub secret.

**Reason.** No AWS credentials in CI, nothing expires, and GitHub scans use exactly the same path as web scans.
