# Creates an S3 bucket with the AWS CLI instead of the aws_s3_bucket resource.
# Learner Lab's service control policy denies s3:GetBucketObjectLockConfiguration, which the AWS provider
# calls on every read of aws_s3_bucket, so that resource always fails there (docs/decisions/005).
# Bucket settings (versioning, encryption, public access block, ...) are still managed as normal resources.

resource "terraform_data" "bucket" {
  input = {
    name          = var.name
    region        = var.region
    force_destroy = var.force_destroy
  }

  provisioner "local-exec" {
    interpreter = ["bash", "-c"]
    command     = <<-EOT
      set -euo pipefail
      if aws s3api head-bucket --bucket "${var.name}" --region "${var.region}" 2>/dev/null; then
        echo "bucket ${var.name} already exists"
      elif [ "${var.region}" = "us-east-1" ]; then
        aws s3api create-bucket --bucket "${var.name}" --region us-east-1 >/dev/null
      else
        aws s3api create-bucket --bucket "${var.name}" --region "${var.region}" \
          --create-bucket-configuration LocationConstraint="${var.region}" >/dev/null
      fi
      aws s3api wait bucket-exists --bucket "${var.name}" --region "${var.region}"
    EOT
  }

  provisioner "local-exec" {
    when        = destroy
    interpreter = ["bash", "-c"]
    command     = <<-EOT
      if [ "${self.input.force_destroy}" = "true" ]; then
        aws s3 rb "s3://${self.input.name}" --force --region "${self.input.region}"
      else
        echo "keeping bucket ${self.input.name} (force_destroy = false)"
      fi
    EOT
  }
}
