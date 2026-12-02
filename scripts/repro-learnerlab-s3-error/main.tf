# Reproduces the Learner Lab problem behind infra/modules/cli-bucket (decision 005):
# the plain aws_s3_bucket resource creates the bucket, then fails reading its object lock configuration
# because the lab's service control policy denies s3:GetBucketObjectLockConfiguration.
#
#   terraform init && terraform apply -auto-approve     # shows the AccessDenied error
#   ./cleanup.sh                                        # deletes the bucket and the local state

terraform {
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = ">= 5.0, < 7.0"
    }
  }
}

provider "aws" {
  region = "us-east-1"
}

data "aws_caller_identity" "current" {}

resource "aws_s3_bucket" "repro" {
  bucket        = "releaseguard-scp-repro-${data.aws_caller_identity.current.account_id}"
  force_destroy = true
}
