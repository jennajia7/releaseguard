# Creates the remote-state bucket for one AWS account. Run once per account, before infra/.
# This folder uses local state on purpose; the bucket it creates holds everyone else's state.

terraform {
  required_version = ">= 1.10"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = ">= 5.0, < 7.0"
    }
  }
}

provider "aws" {
  region = var.region
}

data "aws_caller_identity" "current" {}

module "state_bucket" {
  source = "../modules/cli-bucket"
  name   = "${var.name_prefix}-tfstate-${data.aws_caller_identity.current.account_id}"
  region = var.region
}

resource "aws_s3_bucket_versioning" "state" {
  bucket = module.state_bucket.name
  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "state" {
  bucket = module.state_bucket.name
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_s3_bucket_public_access_block" "state" {
  bucket                  = module.state_bucket.name
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}
