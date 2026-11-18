data "aws_iam_role" "lab" {
  name = var.lab_role_name
}

locals {
  # Single source of truth for pentest targets, passed to the backend and workers as an env var.
  approved_targets_json = jsonencode(jsondecode(file("${path.module}/../config/approved-targets.json")))
}

module "network" {
  source      = "./modules/network"
  name_prefix = var.name_prefix
  region      = var.region
  enable_nat  = var.enable_nat
}

module "data" {
  source      = "./modules/data"
  name_prefix = var.name_prefix
}

module "queue" {
  source      = "./modules/queue"
  name_prefix = var.name_prefix
}

module "compute" {
  source                = "./modules/compute"
  name_prefix           = var.name_prefix
  region                = var.region
  task_role_arn         = data.aws_iam_role.lab.arn
  vpc_id                = module.network.vpc_id
  jobs_table_name       = module.data.jobs_table_name
  artifacts_bucket_name = module.data.artifacts_bucket_name
  approved_targets_json = local.approved_targets_json
  max_scan_minutes      = var.max_scan_minutes
  fail_on               = var.fail_on
}

# TODO (see docs/backlog.md):
# module "api"      - API Gateway, API key + usage plan, API/dispatcher/finalizer Lambdas, EventBridge rules
# module "frontend" - S3 + CloudFront with Origin Access Control
# module "notify"   - SNS topic + email subscription
