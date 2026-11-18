#!/usr/bin/env bash
# Submits a zip through the same path GitHub Actions uses (POST /uploads, then PUT to S3) and follows the job
# in DynamoDB until it finishes. Usage: scripts/demo-scan.sh <source.zip> [owner/repo] [commitSha]
# Needs Learner Lab credentials (see README) and a deployed stack.
set -euo pipefail
cd "$(dirname "$0")/.."

zip="${1:?usage: scripts/demo-scan.sh <source.zip> [owner/repo] [commitSha]}"
repo="${2:-Yang-Zhang1994/releaseguard}"
sha="${3:-$(printf 'demo-%s-%s' "$(date +%s)" "$RANDOM" | shasum | cut -c1-40)}"

api=$(terraform -chdir=infra output -raw api_url)
key=$(terraform -chdir=infra output -raw ci_api_key)
table=$(terraform -chdir=infra output -raw jobs_table_name)

start=$(date +%s)
upload=$(curl -sf -X POST "$api/uploads" -H "x-api-key: $key" -H 'content-type: application/json' \
  -d "{\"repoId\":\"$repo\",\"commitSha\":\"$sha\"}")
curl -sf -X PUT -H 'content-type: application/zip' --upload-file "$zip" \
  "$(echo "$upload" | python3 -c 'import json,sys; print(json.load(sys.stdin)["uploadUrl"])')"
echo "uploaded $zip as $(echo "$upload" | python3 -c 'import json,sys; print(json.load(sys.stdin)["sourceKey"])')"

while :; do
  row=$(aws dynamodb query --table-name "$table" --index-name commit-history \
    --key-condition-expression 'commitSha = :s' --expression-attribute-values "{\":s\":{\"S\":\"$sha\"}}" \
    --query 'Items[0].[jobId.S, sastStatus.S, status.S, verdict.S, errorReason.S]' --output text)
  printf '%4ss  job=%s  sastStatus=%s  status=%s  verdict=%s  error=%s\n' "$(( $(date +%s) - start ))" $row
  case "$row" in *COMPLETED*COMPLETED*|*ERROR*ERROR*|*TIMED_OUT*TIMED_OUT*) break ;; esac
  [ $(( $(date +%s) - start )) -gt 600 ] && { echo "gave up after 10 minutes"; exit 1; }
  sleep 4
done
