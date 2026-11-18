import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FALSE_POSITIVE_FILTERS, parseIgnoreFile, toFindings } from '../src/findings.js';

const isImportPathFalsePositive = FALSE_POSITIVE_FILTERS.importPath;

const traversal = (evidence) => ({ id: 'PATH_TRAVERSAL', severity: 'HIGH', description: 'Path traversal sequence detected', line: 1, evidence });

const raw = {
  '/tmp/x/src/app.js': [{ id: 'INSECURE_FUNCTION', severity: 'HIGH', description: 'Usage of eval()', line: 3, evidence: 'eval(x)' }],
  '/tmp/x/src/fixtures/bad.js': [{ id: 'XSS', severity: 'HIGH', description: 'innerHTML', line: 1, evidence: 'el.innerHTML = x' }],
};

test('findings use repo-relative locations', () => {
  assert.deepEqual(toFindings(raw, '/tmp/x/src').findings[0], {
    ruleId: 'INSECURE_FUNCTION', severity: 'HIGH', title: 'Usage of eval()', location: 'app.js:3',
  });
});

test('.releaseguardignore prefixes drop findings', () => {
  const ignore = parseIgnoreFile('# vulnerable on purpose\n./fixtures/   # seeded bugs\n\n');
  assert.deepEqual(ignore, ['fixtures/']);
  assert.equal(toFindings(raw, '/tmp/x/src', ignore).findings.length, 1);
});

test('relative module imports are not path traversal', () => {
  for (const line of [
    "import { a } from '../shared/a.js';",
    "export { b } from '../b.js';",
    "import '../polyfill.js';",
    "const c = require('../c');",
    "const d = await import('../d.js');",
  ]) assert.ok(isImportPathFalsePositive(traversal(line)), line);
});

test('real traversal strings are still reported', () => {
  for (const line of ["fs.readFileSync('../../etc/passwd')", "const p = '../secrets/' + name;"]) {
    assert.ok(!isImportPathFalsePositive(traversal(line)), line);
  }
  const { findings, suppressed } = toFindings({ '/r/a.js': [traversal("import x from '../x.js';"), traversal("open('../../etc/passwd')")] }, '/r');
  assert.equal(findings.length, 1);
  assert.equal(suppressed.importPath, 1);
});

test('weak cipher names must appear as whole words', () => {
  const crypto = (evidence) => ({ id: 'WEAK_CRYPTO', severity: 'MEDIUM', description: 'Weak encryption algorithm', evidence });
  for (const line of ['if (list.includes(x))', 'describe("thing")', 'const nodes = []']) {
    assert.ok(FALSE_POSITIVE_FILTERS.weakCipherSubstring(crypto(line)), line);
  }
  for (const line of ["crypto.createCipheriv('des-ede3-cbc', k, iv)", "const algo = 'RC4';", '// uses Blowfish']) {
    assert.ok(!FALSE_POSITIVE_FILTERS.weakCipherSubstring(crypto(line)), line);
  }
});
