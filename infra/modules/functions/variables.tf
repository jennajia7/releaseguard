variable "name_prefix" {
  type = string
}

variable "backend_dir" {
  description = "backend/ with production node_modules installed (npm ci --omit=dev)"
  type        = string
}

variable "lambda_role_arn" {
  type = string
}

variable "jobs_table_name" {
  type = string
}

variable "jobs_table_stream_arn" {
  type = string
}

variable "artifacts_bucket_name" {
  type = string
}

variable "artifacts_bucket_arn" {
  type = string
}

variable "scan_queue_url" {
  type = string
}

variable "scan_queue_arn" {
  type = string
}

variable "dlq_arn" {
  type = string
}

variable "ecs_cluster_arn" {
  type = string
}

variable "task_definition_arns" {
  type = map(string)
}

variable "worker_subnet_ids" {
  type = list(string)
}

variable "worker_security_group_ids" {
  description = "Security group per worker: { sast = ..., pentest = ... }"
  type        = map(string)
}

variable "approved_targets_json" {
  type = string
}

variable "github_token_secret_name" {
  description = "Secrets Manager secret holding the GitHub token. Created outside Terraform so the token never enters state."
  type        = string
}

variable "alert_topic_arn" {
  description = "SNS topic the finalizer publishes pentest FAIL/WARNING alerts to"
  type        = string
}

variable "max_scan_minutes" {
  type = number
}

variable "dashboard_url" {
  description = "Dashboard URL for links in alert emails"
  type        = string
}
