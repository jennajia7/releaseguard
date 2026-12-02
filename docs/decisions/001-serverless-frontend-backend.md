# 001: Serverless frontend and backend instead of two EC2 instances

**Context.** The proposal used one EC2 instance for React and one for the Node.js backend. The backend only
accepts jobs and returns status; the scans run on Fargate.

**Decision.** React on S3 + CloudFront. Backend on API Gateway + Lambda (Node.js).

**Reason.** Static hosting is enough for React. Lambda fits short requests, needs no patching, runs across AZs,
and charges per request, which matters with Learner Lab credit. Accepted trade-off: cold starts and the
15-minute limit, which don't affect short API calls.
