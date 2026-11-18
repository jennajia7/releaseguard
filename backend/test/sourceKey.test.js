import { test } from 'node:test';
import assert from 'node:assert/strict';
import { githubSourceKey, isValidRepoId, parseGithubSourceKey } from '../src/shared/sourceKey.js';

const sha = 'b'.repeat(40);

test('round-trips repo and commit through the S3 key', () => {
  assert.deepEqual(parseGithubSourceKey(githubSourceKey('team/api', sha)), { repoId: 'team/api', commitSha: sha });
});

test('rejects keys and repo ids that could escape the prefix', () => {
  assert.equal(parseGithubSourceKey(`source/github/../x/${sha}/source.zip`), null);
  assert.equal(parseGithubSourceKey(`source/web/u1/source.zip`), null);
  assert.ok(!isValidRepoId('team/..'));
  assert.ok(!isValidRepoId('a/b/c'));
});
