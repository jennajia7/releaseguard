# 008: Use the course-provided SAST scanner (supersedes 007 for SAST)

**Context.** The course requires extending the provided SAST and/or pentest code
([aanchan/cs6620](https://github.com/aanchan/cs6620)); starting from scratch is not allowed. Decision 007 picked
Semgrep, which would replace the provided scanner.

**Decision.**
- The SAST worker runs the provided `scanner.js`, vendored unchanged in `workers/sast/vendor/`, in a Node.js
  container on Fargate. ReleaseGuard code lives next to it in `workers/sast/src/`.
- ReleaseGuard extends it with: zip download and safe extraction, repo-relative findings, the shared report
  format and verdict rule, a `.releaseguardignore` file, and false-positive filters.
- False-positive filters (counted in `report.suppressed`, never silent):
  - `importPath`: the provided PATH_TRAVERSAL rule flags every string with a parent-directory segment, which
    includes every relative `import`/`require`. Dropped only on module-specifier lines.
  - `weakCipherSubstring`: the provided WEAK_CRYPTO rule matches DES/RC4 inside words like "includes".
    Kept only when the cipher name is a whole word.
- The pentest worker should likewise switch from ZAP to the provided `tester.js` (owner: pentest).

**Reason.** Meets the course requirement, and the scanner is fast (the seeded fixture scans in milliseconds).
Without the two filters our own repo had 98 HIGH findings, 44 of them imports, so the gate would block every PR.
