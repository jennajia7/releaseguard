# 005: Learner Lab: LabRole, one main account, per-account state

**Context.** AWS Academy Learner Lab does not allow creating IAM roles, credentials expire with each session,
and each teammate has a separate AWS account.

**Decision.**
- Terraform never creates IAM roles; every Lambda and ECS task uses `LabRole`, looked up by name.
- All three share the same Terraform code in Git. Each account has its own remote state.
- One teammate's account is the **main** environment for integration and the demo; only its owner applies there.
- State bucket: private, encrypted, versioned, S3 native locking (`use_lockfile`).

**Reason.** One state bucket cannot manage three accounts, and sharing credentials is not allowed. In a real
account we would replace `LabRole` with one minimal role per component.

**Verified 2026-11-18** (account 874849501178): `LabRole` exists and works for Lambda and Fargate; Secrets
Manager and SSM are available. Learner Lab's service control policy denies `s3:GetBucketObjectLockConfiguration`,
which the AWS provider calls on every `aws_s3_bucket` read, so buckets are created with the AWS CLI through
`infra/modules/cli-bucket` and their settings are managed as normal resources.

**To verify** in each account: `aws iam create-role` fails, a Fargate task and a Lambda can run with `LabRole`,
and Secrets Manager or SSM SecureString is available for the GitHub token.
