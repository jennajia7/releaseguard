// GET /scans?repoId=&limit=&nextToken=  (GSI repo-history, newest first)
// GET /commits/{sha}                     (GSI commit-history)
// Contract: docs/contracts/api.md
import { QueryCommand } from '@aws-sdk/lib-dynamodb';
import { ddb } from '../shared/clients.js';
import { json, publicJob } from '../shared/http.js';
import { isValidSha } from '../shared/sourceKey.js';

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

function decodeToken(token) {
  try {
    return JSON.parse(Buffer.from(token, 'base64url').toString('utf-8'));
  } catch {
    return undefined;
  }
}

function page({ Items = [], LastEvaluatedKey }) {
  return {
    items: Items.map(publicJob),
    nextToken: LastEvaluatedKey ? Buffer.from(JSON.stringify(LastEvaluatedKey)).toString('base64url') : null,
  };
}

async function byCommit(deps, sha) {
  if (!isValidSha(sha)) return json(400, { error: 'sha must be a full 40-character SHA' });
  const res = await deps.ddb.send(new QueryCommand({
    TableName: process.env.JOBS_TABLE,
    IndexName: 'commit-history',
    KeyConditionExpression: 'commitSha = :s',
    ExpressionAttributeValues: { ':s': sha },
  }));
  const items = (res.Items ?? []).map(publicJob).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return json(200, { items, nextToken: null });
}

async function byRepo(deps, query) {
  const { repoId, limit, nextToken } = query;
  if (!repoId) return json(400, { error: 'repoId is required' });

  const n = limit === undefined ? DEFAULT_LIMIT : Number(limit);
  if (!Number.isInteger(n) || n < 1 || n > MAX_LIMIT) return json(400, { error: `limit must be 1-${MAX_LIMIT}` });

  const startKey = nextToken ? decodeToken(nextToken) : undefined;
  if (nextToken && !startKey) return json(400, { error: 'nextToken is invalid' });

  const res = await deps.ddb.send(new QueryCommand({
    TableName: process.env.JOBS_TABLE,
    IndexName: 'repo-history',
    KeyConditionExpression: 'repoId = :r',
    ExpressionAttributeValues: { ':r': repoId },
    ScanIndexForward: false,
    Limit: n,
    ExclusiveStartKey: startKey,
  }));
  return json(200, page(res));
}

export async function handle(event, deps) {
  const sha = event.pathParameters?.sha;
  if (sha !== undefined) return byCommit(deps, sha);
  return byRepo(deps, event.queryStringParameters ?? {});
}

export const handler = (event) => handle(event, { ddb });
