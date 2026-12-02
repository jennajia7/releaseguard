#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
account=$(aws sts get-caller-identity --query Account --output text)
aws s3 rb "s3://releaseguard-scp-repro-${account}" --force 2>/dev/null || true
rm -rf .terraform .terraform.lock.hcl terraform.tfstate terraform.tfstate.backup
echo "cleaned up"
