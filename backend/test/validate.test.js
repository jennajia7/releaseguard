import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isUrlInScope } from '../src/shared/targets.js';
import { validateScanRequest } from '../src/shared/validate.js';

const targets = [{ id: 'team-test-api', name: 'Test API', baseUrl: 'https://api.test.example' }];
const sha = 'a'.repeat(40);

test('accepts a valid BOTH request and expands scan types', () => {
  const body = { scanType: 'BOTH', repoId: 'team/api', commitSha: sha, sourceKey: 'source/u1/source.zip', targetId: 'team-test-api' };
  assert.deepEqual(validateScanRequest(body, targets), { errors: [], scanTypes: ['SAST', 'PENTEST'] });
});

test('rejects unapproved targets even if the dropdown is bypassed', () => {
  const { errors } = validateScanRequest({ scanType: 'PENTEST', repoId: 'team/api', targetId: 'https://evil.example' }, targets);
  assert.deepEqual(errors, ['targetId is not an approved target']);
});

test('rejects short SHAs and missing source', () => {
  const { errors } = validateScanRequest({ scanType: 'SAST', repoId: 'team/api', commitSha: 'abc123' }, targets);
  assert.equal(errors.length, 2);
});

test('redirect scope check allows only https on the target host', () => {
  const [target] = targets;
  assert.ok(isUrlInScope('https://api.test.example/users/1', target));
  assert.ok(!isUrlInScope('http://api.test.example/users/1', target));
  assert.ok(!isUrlInScope('https://evil.example/', target));
  assert.ok(!isUrlInScope('https://api.test.example.evil.example/', target));
  assert.ok(!isUrlInScope('not a url', target));
});
