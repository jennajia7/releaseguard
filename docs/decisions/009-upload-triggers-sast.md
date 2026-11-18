# 009: A GitHub upload triggers the SAST scan through an S3 event

**Context.** Decision 006 had GitHub Actions upload the source and then call `POST /scans`. The team's SAST flow
is GitHub Actions → S3 → Lambda → SQS → Fargate → DynamoDB → commit status.

**Decision.** GitHub Actions calls `POST /uploads` with `repoId` and `commitSha` and receives a presigned URL for
`source/github/<owner>/<repo>/<sha>/source.zip`. The S3 `ObjectCreated` event on `source/github/` invokes the
`sourceUploaded` Lambda, which creates the job and queues it. Web scans still use `POST /scans`.

**Reason.** One request fewer in CI, no AWS credentials in GitHub, and the S3 key carries the repo and commit so
the event alone is enough. The jobId is derived from the S3 object and event sequencer, so a redelivered event
cannot create a second job, while re-running the workflow creates a new one.
