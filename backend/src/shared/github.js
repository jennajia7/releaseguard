// GitHub Commit Status API. The token (Commit statuses: write only) is read from Secrets Manager once per container.
import { GetSecretValueCommand } from '@aws-sdk/client-secrets-manager';
import { GITHUB_CONTEXT } from './constants.js';

let cachedToken;

async function getToken(secrets, secretId) {
  cachedToken ??= (await secrets.send(new GetSecretValueCommand({ SecretId: secretId }))).SecretString.trim();
  return cachedToken;
}

const DESCRIPTIONS = {
  pending: 'ReleaseGuard scan in progress',
  success: 'ReleaseGuard scan passed',
  failure: 'ReleaseGuard found blocking vulnerabilities',
  error: 'ReleaseGuard could not complete the scan',
};

export function describe(state, job) {
  const counts = job.sastCounts ?? job.pentestCounts;
  const detail = counts ? ` (${counts.HIGH} high, ${counts.MEDIUM} medium)` : '';
  const reason = state === 'error' && job.errorReason ? ` (${job.errorReason})` : '';
  return `${DESCRIPTIONS[state]}${state === 'pending' ? '' : detail}${reason}`.slice(0, 140);
}

export async function postCommitStatus({ secrets, secretId, fetchImpl = fetch }, { repoId, commitSha, state, description }) {
  const res = await fetchImpl(`https://api.github.com/repos/${repoId}/statuses/${commitSha}`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${await getToken(secrets, secretId)}`,
      accept: 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
      'user-agent': 'releaseguard',
    },
    body: JSON.stringify({ state, context: GITHUB_CONTEXT, description }),
  });
  if (!res.ok) throw new Error(`GitHub status ${res.status}: ${(await res.text()).slice(0, 300)}`);
}
