// Trigger: DynamoDB stream on the jobs table (NEW_AND_OLD_IMAGES).
// - New job with a commit: GitHub "pending".
// - All requested scans terminal: set the overall status/verdict once (conditional write).
// - Overall result just appeared: GitHub success/failure/error, the end-to-end latency metric, and an SNS
//   alert when the pentest found problems.
import { PublishCommand } from '@aws-sdk/client-sns';
import { unmarshall } from '@aws-sdk/util-dynamodb';
import { ddb, secrets, sns } from '../shared/clients.js';
import { alertFor, finalizeJob, toGithubState } from '../shared/finalize.js';
import { describe, postCommitStatus } from '../shared/github.js';
import { finalizeOverall } from '../shared/jobStore.js';
import { log, metric } from '../shared/log.js';
import { isTerminal } from '../shared/states.js';

async function notifyGithub(deps, job) {
  if (!job.commitSha || !process.env.GITHUB_TOKEN_SECRET) return;
  const state = toGithubState(job.status, job.verdict);
  await postCommitStatus(
    { secrets: deps.secrets, secretId: process.env.GITHUB_TOKEN_SECRET, fetchImpl: deps.fetch },
    { repoId: job.repoId, commitSha: job.commitSha, state, description: describe(state, job) },
  );
  log('info', 'github status posted', { jobId: job.jobId, state });
}

async function sendAlert(deps, job) {
  const alert = alertFor(job, { dashboardUrl: process.env.DASHBOARD_URL });
  if (!alert || !process.env.ALERT_TOPIC_ARN) return;
  await deps.sns.send(new PublishCommand({ TopicArn: process.env.ALERT_TOPIC_ARN, Subject: alert.subject, Message: alert.message }));
  log('info', 'alert sent', { jobId: job.jobId, verdict: job.pentestVerdict });
}

export async function handle(event, deps) {
  for (const record of event.Records) {
    if (record.eventName === 'REMOVE') continue;
    const job = unmarshall(record.dynamodb.NewImage);
    const old = record.dynamodb.OldImage ? unmarshall(record.dynamodb.OldImage) : null;

    if (record.eventName === 'INSERT') {
      await notifyGithub(deps, job);
    }

    if (!isTerminal(job.status)) {
      const result = finalizeJob(job);
      if (result) {
        const won = await finalizeOverall(deps.ddb, process.env.JOBS_TABLE, job.jobId, { ...result, finalizedAt: new Date().toISOString() });
        if (won) log('info', 'job finalized', { jobId: job.jobId, ...result });
      }
      continue;
    }

    // The overall result was written by the previous step; this stream record is that write.
    if (job.finalizedAt && !old?.finalizedAt) {
      await notifyGithub(deps, job);
      await sendAlert(deps, job);
      metric('EndToEndLatency', new Date(job.finalizedAt) - new Date(job.createdAt), 'Milliseconds', { Trigger: job.trigger ?? 'web' });
    }
  }
}

// The Lambda runtime passes (event, context, callback), so dependencies are bound here rather than as a parameter.
export const handler = (event) => handle(event, { ddb, secrets, sns, fetch });
