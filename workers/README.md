# Scan workers

Fargate containers started by the dispatcher, one task per scan. Contracts:
`docs/contracts/sqs-message.md` (inputs) and `docs/contracts/report-schema.md` (output).

| Worker | Tool | Status |
|---|---|---|
| `sast/` | Semgrep with local rules in `sast/rules/` | `--local` mode works; AWS mode TODO |
| `pentest/` | ZAP `zap-api-scan.py` | Target check done; scan TODO |

`common/report.py` holds the severity mapping, verdict rule, and normalizers for both tools.

```bash
make build-workers   # build both images (context = repo root)
make scan-fixture    # run the SAST worker on fixtures/vulnerable-sample
```
