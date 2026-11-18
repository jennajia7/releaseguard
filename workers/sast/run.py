"""SAST worker: run Semgrep on an uploaded source zip and write a normalized report.

Local:   python run.py --local <dir>          (prints the report, no AWS)
Fargate: env JOB_ID, SOURCE_KEY, JOBS_TABLE, ARTIFACTS_BUCKET, FAIL_ON (set by Terraform and the dispatcher)
"""

import argparse
import json
import os
import subprocess
import sys
from datetime import datetime, timezone

from common.report import build_report, normalize_semgrep

RULES_DIR = os.environ.get("RULES_DIR", os.path.join(os.path.dirname(__file__), "rules"))


def run_semgrep(source_dir):
    proc = subprocess.run(
        ["semgrep", "scan", "--config", os.path.abspath(RULES_DIR), "--json", "--metrics=off",
         "--disable-version-check", "."],
        cwd=source_dir, capture_output=True, text=True, timeout=600,  # cwd keeps finding paths repo-relative
    )
    # Without --error, Semgrep exits 0 whether or not it finds anything; non-zero means it broke.
    if proc.returncode != 0:
        raise RuntimeError(f"semgrep failed ({proc.returncode}): {proc.stderr[-2000:]}")
    return json.loads(proc.stdout)


def semgrep_version():
    return subprocess.run(["semgrep", "--version"], capture_output=True, text=True).stdout.strip()


def scan(source_dir, job_id, fail_on):
    started = datetime.now(timezone.utc)
    raw = run_semgrep(source_dir)
    finished = datetime.now(timezone.utc)
    report = build_report(job_id=job_id, scan_type="SAST", tool="semgrep", tool_version=semgrep_version(),
                          findings=normalize_semgrep(raw), started_at=started, finished_at=finished, fail_on=fail_on)
    return report, raw


def run_job():
    # TODO (backlog: SAST worker):
    # 1. Conditional update sastStatus DISPATCHED -> RUNNING, sastStartedAt. If the condition fails, exit 0 (duplicate).
    # 2. Download s3://ARTIFACTS_BUCKET/SOURCE_KEY and unzip to a temp dir. Missing -> ERROR / SOURCE_MISSING.
    # 3. report, raw = scan(tmp_dir, JOB_ID, FAIL_ON)
    # 4. Upload reports/<jobId>/sast.json and sast-raw.json.
    # 5. Conditional update RUNNING -> COMPLETED with sastVerdict, sastCounts, sastReportKey, sastFinishedAt.
    # On any exception: RUNNING -> ERROR / SCANNER_ERROR, log with jobId, exit 1.
    raise NotImplementedError("AWS mode is not implemented yet; use --local")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--local", metavar="DIR", help="scan a local directory and print the report")
    args = parser.parse_args()

    if args.local:
        report, _ = scan(args.local, job_id="local", fail_on=os.environ.get("FAIL_ON", "HIGH"))
        json.dump(report, sys.stdout, indent=2)
        print()
        return
    run_job()


if __name__ == "__main__":
    main()
