variable "name_prefix" {
  type = string
}

variable "region" {
  type = string
}

variable "task_role_arn" {
  description = "Used as both execution and task role (LabRole in Learner Lab)"
  type        = string
}

variable "vpc_id" {
  type = string
}

variable "jobs_table_name" {
  type = string
}

variable "artifacts_bucket_name" {
  type = string
}

variable "approved_targets_json" {
  type = string
}

variable "max_scan_minutes" {
  type = number
}

variable "fail_on" {
  type = string
}

variable "vpc_cidr" {
  type = string
}

variable "gateway_prefix_list_ids" {
  type = list(string)
}

variable "sast_endpoints_only" {
  description = "Limit SAST worker egress to VPC endpoints (requires interface endpoints)"
  type        = bool
}
