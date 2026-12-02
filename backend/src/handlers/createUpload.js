// POST /uploads. Contract: docs/contracts/api.md
import { randomUUID } from 'node:crypto';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { s3 } from '../shared/clients.js';
import { json } from '../shared/http.js';
import { githubSourceKey, isValidRepoId, isValidSha } from '../shared/sourceKey.js';

const EXPIRES_IN = 900;

export async function handler(event) {
  let body;
  try {
    body = JSON.parse(event.body ?? '{}');
  } catch {
    return json(400, { error: 'body must be valid JSON' });
  }

  const { repoId, commitSha } = body;
  let sourceKey;
  if (commitSha !== undefined) {
    // GitHub path: the upload itself triggers the scan (sourceUploaded).
    if (!isValidRepoId(repoId)) return json(400, { error: 'repoId must look like owner/repo' });
    if (!isValidSha(commitSha)) return json(400, { error: 'commitSha must be a full 40-character SHA' });
    sourceKey = githubSourceKey(repoId, commitSha);
  } else {
    // Web path: the dashboard uploads, then calls POST /scans with this sourceKey.
    sourceKey = `source/web/u_${randomUUID()}/source.zip`;
  }

  const uploadUrl = await getSignedUrl(
    s3,
    new PutObjectCommand({ Bucket: process.env.ARTIFACTS_BUCKET, Key: sourceKey, ContentType: 'application/zip' }),
    { expiresIn: EXPIRES_IN },
  );
  return json(200, { uploadUrl, sourceKey, expiresIn: EXPIRES_IN });
}
