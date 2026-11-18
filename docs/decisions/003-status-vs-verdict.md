# 003: Separate `status` from `verdict`

**Context.** A single `FAILED` state is ambiguous: did the scan find vulnerabilities, or did the scanner break?

**Decision.** `status` (`QUEUED → DISPATCHED → RUNNING → COMPLETED | ERROR | TIMED_OUT`) says whether the system
worked. `verdict` (`PASS | WARNING | FAIL`) says what the scan found and exists only when `COMPLETED`.

**Reason.** GitHub needs the difference: `failure` blocks for findings, `error` signals a system problem.
A system problem is never reported as a pass.
