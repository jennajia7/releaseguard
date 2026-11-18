import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { scan } from '../src/worker.js';

const fixture = fileURLToPath(new URL('../../../fixtures/vulnerable-sample', import.meta.url));

test('every seeded vulnerability category is detected in the fixture', () => {
  const { report } = scan(fixture, { jobId: 't1' });
  const categories = new Set(report.findings.map((f) => f.ruleId));
  for (const id of ['HARDCODED_SECRET', 'SQL_INJECTION', 'NOSQL_INJECTION', 'XSS', 'PATH_TRAVERSAL', 'INSECURE_FUNCTION',
    'HARDCODED_IP', 'INSECURE_RANDOM', 'SENSITIVE_DATA_LOG', 'SECURITY_TODO', 'WEAK_CRYPTO']) {
    assert.ok(categories.has(id), `missing ${id}`);
  }
  assert.equal(report.verdict, 'FAIL');
  assert.ok(report.durationMs < 10_000);
});
