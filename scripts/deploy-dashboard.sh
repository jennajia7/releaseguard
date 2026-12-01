#!/usr/bin/env bash
# Rebuild and redeploy the dashboard, the scan API Lambda and the site Lambda.
# The AWS resources already exist (see PROGRESS.md); this only updates their code.
# Usage: scripts/deploy-dashboard.sh

set -euo pipefail

export AWS_REGION=us-east-1

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SITE_BUCKET="rg-dashboard-679661514199"
SCAN_API_URL="https://vlypiik02a.execute-api.us-east-1.amazonaws.com"
SITE_URL="https://xdtq0npi0b.execute-api.us-east-1.amazonaws.com"

mkdir -p "$ROOT/out"

for name in scan-api dashboard-site; do
  echo "Updating Lambda rg-${name}"
  rm -f "$ROOT/out/${name}.zip"
  (cd "$ROOT/lambdas/${name}" && zip -q "$ROOT/out/${name}.zip" index.mjs)
  aws lambda update-function-code --function-name "rg-${name}" --zip-file "fileb://$ROOT/out/${name}.zip" --query LastUpdateStatus --output text
  aws lambda wait function-updated-v2 --function-name "rg-${name}"
done

echo "Building the dashboard"
cd "$ROOT/dashboard"
npm ci --no-audit --no-fund
npm run build
printf '{\n  "apiBase": "%s"\n}\n' "$SCAN_API_URL" > dist/config.json

echo "Uploading to s3://${SITE_BUCKET}"
aws s3 sync dist/ "s3://${SITE_BUCKET}/" --delete --only-show-errors

echo "Done: ${SITE_URL}"
