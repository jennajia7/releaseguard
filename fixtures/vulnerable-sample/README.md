# Seeded vulnerable sample

Fixed input for the SAST acceptance targets: **100% of seeded bugs detected** and **< 10 s scan time**.

| Seed | File:line | Bug | Expected rule | Severity |
|---|---|---|---|---|
| SEED-1 | `app.py:17` | `eval()` on input | `python-eval` | HIGH |
| SEED-2 | `app.py:12` | SQL built with an f-string | `python-sql-string-format` | HIGH |
| SEED-3 | `app.py:21` | `subprocess` with `shell=True` | `python-subprocess-shell` | HIGH |
| SEED-4 | `app.py:6` | Hardcoded password | `python-hardcoded-password` | MEDIUM |

Expected verdict: `FAIL` (`HIGH: 3, MEDIUM: 1`). Run it with `make scan-fixture`.

When you add a seed, add a matching rule in `workers/sast/rules/` and a row here.
