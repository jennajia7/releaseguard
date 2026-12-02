// GET /scans/{jobId}. Contract: docs/contracts/api.md
import { GetCommand } from '@aws-sdk/lib-dynamodb';
import { ddb } from '../shared/clients.js';
import { json, publicJob } from '../shared/http.js';

export async function handle(event, deps) {
  const jobId = event.pathParameters?.jobId;
  const { Item: job } = await deps.ddb.send(new GetCommand({ TableName: process.env.JOBS_TABLE, Key: { jobId } }));
  if (!job) return json(404, { error: 'job not found' });
  return json(200, publicJob(job));
}

export const handler = (event) => handle(event, { ddb });
