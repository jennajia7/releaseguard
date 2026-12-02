// GET /scans/{jobId}/report?scan=SAST|PENTEST. Contract: docs/contracts/api.md
import { GetObjectCommand } from '@aws-sdk/client-s3';
import { GetCommand } from '@aws-sdk/lib-dynamodb';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { ddb, s3 } from '../shared/clients.js';
import { SCAN_FIELD_PREFIX } from '../shared/constants.js';
import { json } from '../shared/http.js';

const EXPIRES_IN = 900;

export async function handle(event, deps) {
  const jobId = event.pathParameters?.jobId;
  const { Item: job } = await deps.ddb.send(new GetCommand({ TableName: process.env.JOBS_TABLE, Key: { jobId } }));
  if (!job) return json(404, { error: 'job not found' });

  // Default to the job's only scan; a BOTH job must say which report it wants.
  const scan = event.queryStringParameters?.scan ?? (job.scanTypes.length === 1 ? job.scanTypes[0] : undefined);
  if (!scan || !job.scanTypes.includes(scan)) {
    return json(400, { error: `scan must be one of ${job.scanTypes.join(', ')}` });
  }

  const key = job[`${SCAN_FIELD_PREFIX[scan]}ReportKey`];
  if (!key) return json(404, { error: 'report not available' });

  const url = await deps.presign(
    new GetObjectCommand({ Bucket: process.env.ARTIFACTS_BUCKET, Key: key, ResponseContentType: 'application/json' }),
    EXPIRES_IN,
  );
  return json(200, { url, expiresIn: EXPIRES_IN });
}

export const handler = (event) => handle(event, {
  ddb,
  presign: (command, expiresIn) => getSignedUrl(s3, command, { expiresIn }),
});
