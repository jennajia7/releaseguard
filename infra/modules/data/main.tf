data "aws_caller_identity" "current" {}

resource "aws_dynamodb_table" "jobs" {
  name         = "${var.name_prefix}-jobs"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "jobId"

  attribute {
    name = "jobId"
    type = "S"
  }

  attribute {
    name = "repoId"
    type = "S"
  }

  attribute {
    name = "createdAt"
    type = "S"
  }

  attribute {
    name = "commitSha"
    type = "S"
  }

  global_secondary_index {
    name            = "repo-history"
    hash_key        = "repoId"
    range_key       = "createdAt"
    projection_type = "ALL"
  }

  global_secondary_index {
    name            = "commit-history"
    hash_key        = "commitSha"
    range_key       = "repoId"
    projection_type = "ALL"
  }

  # The finalizer (overall status, GitHub status, alerts) reacts to this stream.
  stream_enabled   = true
  stream_view_type = "NEW_AND_OLD_IMAGES"

  point_in_time_recovery {
    enabled = false
  }
}

# Source uploads (source/) and reports (reports/).
module "artifacts_bucket" {
  source        = "../cli-bucket"
  name          = "${var.name_prefix}-artifacts-${data.aws_caller_identity.current.account_id}"
  region        = var.region
  force_destroy = true # Learner Lab environments are torn down often
}

resource "aws_s3_bucket_public_access_block" "artifacts" {
  bucket                  = module.artifacts_bucket.name
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_server_side_encryption_configuration" "artifacts" {
  bucket = module.artifacts_bucket.name
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_s3_bucket_lifecycle_configuration" "artifacts" {
  bucket = module.artifacts_bucket.name
  rule {
    id     = "expire-source-uploads"
    status = "Enabled"
    filter {
      prefix = "source/"
    }
    expiration {
      days = var.source_retention_days
    }
  }
}

# Browsers upload source zips and download reports through presigned URLs.
resource "aws_s3_bucket_cors_configuration" "artifacts" {
  bucket = module.artifacts_bucket.name
  cors_rule {
    allowed_methods = ["GET", "PUT"]
    allowed_origins = var.cors_allowed_origins
    allowed_headers = ["*"]
    max_age_seconds = 3000
  }
}
