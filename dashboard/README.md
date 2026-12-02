# Dashboard (React + Vite)

Start a SAST scan (upload a .zip), a pentest of an approved target, or both; follow the job; read the
reports; see the history of scans started from the dashboard (`repoId` `web`; GitHub scans open by `?job=` link). API contract: [`docs/contracts/api.md`](../docs/contracts/api.md).

```bash
npm ci
npm run dev                    # demo mode: public/config.json has no apiBase, sample reports from public/
scripts/deploy-dashboard.sh    # (repo root) build and upload to this environment's site bucket
```

Deployed, `config.json` is `{"apiBase": "/api"}`: the site Lambda serves these files from a private bucket and
proxies `/api/*` to the REST API with the dashboard's API key, so the browser never holds a key (decision 012).

To run the dev server against a deployed stack, set `apiBase` in `public/config.json` to
`<terraform output dashboard_url>/api` and add `dashboard_dev_origins = ["http://localhost:5173"]` to
`terraform.tfvars` (presigned S3 uploads and report downloads check the browser origin).

The sample reports (`public/sample-sast.json`, `public/sample-pentest.json`) are real outputs from
`make scan-fixture` and `make pentest-local`.
