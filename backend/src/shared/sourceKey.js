// GitHub source uploads live at source/github/<owner>/<repo>/<sha>/source.zip, so the S3 event alone
// tells sourceUploaded which repo and commit to scan.
const REPO_PATTERN = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const SHA_PATTERN = /^[0-9a-f]{40}$/;
const KEY_PATTERN = /^source\/github\/([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)\/([0-9a-f]{40})\/source\.zip$/;

export function isValidRepoId(repoId) {
  return typeof repoId === 'string' && REPO_PATTERN.test(repoId) && !repoId.split('/').some((p) => p === '.' || p === '..');
}

export function isValidSha(sha) {
  return typeof sha === 'string' && SHA_PATTERN.test(sha);
}

export function githubSourceKey(repoId, commitSha) {
  return `source/github/${repoId}/${commitSha}/source.zip`;
}

export function parseGithubSourceKey(key) {
  const m = key.match(KEY_PATTERN);
  return m && isValidRepoId(m[1]) ? { repoId: m[1], commitSha: m[2] } : null;
}
