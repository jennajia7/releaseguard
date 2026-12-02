#!/usr/bin/env bash
# Builds the dashboard and uploads it to this environment's private site bucket (infra/modules/site).
# Run after terraform apply and after dashboard changes. Needs Learner Lab credentials.
# Usage: scripts/deploy-dashboard.sh
set -euo pipefail
cd "$(dirname "$0")/.."

bucket=$(terraform -chdir=infra output -raw dashboard_bucket_name)
url=$(terraform -chdir=infra output -raw dashboard_url)

(cd dashboard && npm ci --no-audit --no-fund --silent && npm run build)

# Same-origin API: the site Lambda proxies /api/* to the REST API with the dashboard key (decision 012).
# Demo samples are for local development only.
printf '{\n  "apiBase": "/api"\n}\n' > dashboard/dist/config.json
rm -f dashboard/dist/sample-*.json

aws s3 sync dashboard/dist/ "s3://$bucket/" --delete --only-show-errors
echo "Dashboard: $url"
