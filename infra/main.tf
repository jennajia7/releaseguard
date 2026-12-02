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

  enable_interface_endpoints = var.enable_interface_endpoints
}

module "data" {
  source      = "./modules/data"
  name_prefix = var.name_prefix
  region      = var.region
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

module "notify" {
  source      = "./modules/notify"
  name_prefix = var.name_prefix
  alert_email = var.alert_email
}

module "functions" {
  source                   = "./modules/functions"
  name_prefix              = var.name_prefix
  backend_dir              = "${path.module}/../backend"
  lambda_role_arn          = data.aws_iam_role.lab.arn
  jobs_table_name          = module.data.jobs_table_name
  jobs_table_stream_arn    = module.data.jobs_table_stream_arn
  artifacts_bucket_name    = module.data.artifacts_bucket_name
  artifacts_bucket_arn     = module.data.artifacts_bucket_arn
  scan_queue_url           = module.queue.scan_queue_url
  scan_queue_arn           = module.queue.scan_queue_arn
  dlq_arn                  = module.queue.dlq_arn
  ecs_cluster_arn          = module.compute.cluster_arn
  task_definition_arns     = module.compute.task_definition_arns
  worker_subnet_ids        = module.network.private_subnet_ids
  worker_security_group_id = module.compute.worker_security_group_id
  approved_targets_json    = local.approved_targets_json
  github_token_secret_name = var.github_token_secret_name
  alert_topic_arn          = module.notify.topic_arn
  max_scan_minutes         = var.max_scan_minutes
}

module "api" {
  source                      = "./modules/api"
  name_prefix                 = var.name_prefix
  create_upload_invoke_arn    = module.functions.create_upload_invoke_arn
  create_upload_function_name = module.functions.create_upload_function_name
}

module "monitoring" {
  source                 = "./modules/monitoring"
  name_prefix            = var.name_prefix
  region                 = var.region
  cluster_name           = module.compute.cluster_name
  worker_log_group_names = module.compute.worker_log_group_names
  function_names         = module.functions.function_names
  scan_queue_name        = module.queue.scan_queue_name
  dlq_name               = module.queue.dlq_name
  alarm_topic_arn        = var.alarm_topic_arn
}

# TODO (see docs/backlog.md):
# - dashboard routes on the api module (POST /scans, GET /scans, ...)
# module "frontend" - S3 + CloudFront with Origin Access Control
