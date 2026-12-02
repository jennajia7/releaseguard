# 012: Dashboard served by a Lambda from a private bucket, API key held server side

**Context.** The design (decision 001) puts the React dashboard on S3 + CloudFront with Origin Access Control.
Learner Lab cannot create CloudFront distributions, OAC or OAI. The dashboard also needs to call the REST API,
whose routes all require `x-api-key`; a key shipped in browser code would be public.

**Decision.** `infra/modules/site`:
- The built dashboard lives in a private S3 bucket (public access fully blocked).
- An HTTP API sends every request to one Lambda (`backend/src/handlers/dashboardSite.js`) that serves the files
  from the bucket (unknown paths fall back to `index.html`) and proxies `/api/*` to the REST API, adding a
  dashboard-only API key from its environment. Only `content-type` and `accept` are forwarded.
- The dashboard key has its own usage plan (10 req/s, 20,000/day), separate from the CI key.
- Presigned S3 URLs (zip upload, report download) are used from the browser directly; the artifacts bucket's
  CORS allows only the dashboard origin (plus `dashboard_dev_origins` for `npm run dev`).
- `scripts/deploy-dashboard.sh` builds the app, writes `config.json` (`apiBase: "/api"`) and syncs the bucket.

**Reason.** Keeps the bucket private and gives an HTTPS URL without CloudFront. The browser talks only to its own
origin for API calls, so the key never leaves AWS and no API CORS is needed for the deployed dashboard.

**Trade-offs.** No CDN caching (each file is a Lambda invocation; the app is ~160 KB, so this is fine for a
demo). The dashboard itself has no login: anyone with its URL can start scans, limited to approved targets and
throttled by the usage plan. In a normal account, swap the site Lambda for CloudFront + OAC and add Cognito
in front of `/api`.
