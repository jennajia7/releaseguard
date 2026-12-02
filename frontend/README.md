# Dashboard (React)

Owner: Chelsea. Not scaffolded yet. Suggested start:

```bash
cd frontend
npm create vite@latest . -- --template react
npm install
```

Pages (contract: `docs/contracts/api.md`):
- **New scan**: scan type (SAST / Pentest / Both), target dropdown from `GET /targets`, zip upload via
  `POST /uploads`, then `POST /scans`.
- **Jobs**: poll `GET /scans/{jobId}` every few seconds until the status is terminal; show per-scan status,
  verdict, counts, and report links (`GET /scans/{jobId}/report`).
- **History**: `GET /scans?repoId=` and `GET /commits/{sha}`.

Configure the API URL with `VITE_API_URL`. Deployed to S3 + CloudFront by the `frontend` Terraform module.
