// Trigger: DynamoDB stream on the jobs table (NEW_AND_OLD_IMAGES)
export async function handler(event) {
  // TODO:
  // INSERT with commitSha: post GitHub status pending (shared/finalize.js toGithubState).
  // MODIFY: finalizeJob(newImage); if non-null and status not yet terminal, conditional UpdateItem of
  //   status, verdict, finalizedAt. When finalizedAt appears:
  //   - commitSha set: POST /repos/{repoId}/statuses/{sha}, context GITHUB_CONTEXT, token from SSM/Secrets Manager
  //   - pentestVerdict FAIL or WARNING: publish to ALERT_TOPIC_ARN
  // Emit end-to-end latency (finalizedAt - createdAt) as a CloudWatch metric.
  throw new Error('finalizer is not implemented yet');
}
