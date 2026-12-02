import path from 'node:path';

// ReleaseGuard false-positive filters on top of the provided scanner (workers/sast/vendor/scanner.js), see
// docs/decisions/008. Filtered findings are dropped from the verdict but counted in the report.
const MODULE_SPECIFIER_LINE = /^\s*(?:import\b.*\bfrom\s*['"]|export\b.*\bfrom\s*['"]|import\s*['"]|.*\brequire\(\s*['"]|.*\bimport\(\s*['"])/;
const WEAK_CIPHER_WORD = /\b(?:3?des(?:-ede3?)?(?:-cbc|-ecb)?|rc4|rc2|blowfish|bf-cbc)\b/i;

export const FALSE_POSITIVE_FILTERS = {
  // The provided PATH_TRAVERSAL rule flags any string with a parent-directory segment, so every relative import.
  importPath: (v) => v.id === 'PATH_TRAVERSAL' && v.description === 'Path traversal sequence detected' && MODULE_SPECIFIER_LINE.test(v.evidence ?? ''),
  // The provided WEAK_CRYPTO rule matches DES/RC4 inside words such as "includes" or "describe".
  weakCipherSubstring: (v) => v.id === 'WEAK_CRYPTO' && v.description === 'Weak encryption algorithm' && !WEAK_CIPHER_WORD.test(v.evidence ?? ''),
};

function falsePositiveReason(vuln) {
  return Object.keys(FALSE_POSITIVE_FILTERS).find((name) => FALSE_POSITIVE_FILTERS[name](vuln));
}

// Turns scanDirectory() output into report findings with repo-relative paths.
// Paths listed in the repo's .releaseguardignore (one prefix per line, # comments) are dropped.
export function toFindings(results, rootDir, ignorePrefixes = []) {
  const suppressed = Object.fromEntries(Object.keys(FALSE_POSITIVE_FILTERS).map((name) => [name, 0]));
  const findings = Object.entries(results)
    .flatMap(([file, vulns]) => {
      const rel = path.relative(rootDir, file).split(path.sep).join('/');
      return vulns.map((v) => ({ v, location: `${rel}:${v.line}` }));
    })
    .filter(({ location }) => !ignorePrefixes.some((p) => location.startsWith(p)))
    .filter(({ v }) => {
      const reason = falsePositiveReason(v);
      if (reason) suppressed[reason] += 1;
      return !reason;
    })
    .map(({ v, location }) => ({ ruleId: v.id, severity: v.severity, title: v.description, location }));
  return { findings, suppressed };
}

export function parseIgnoreFile(text) {
  return text
    .split('\n')
    .map((line) => line.replace(/\s+#.*$/, '').trim())
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => line.replace(/^\.\//, ''));
}
