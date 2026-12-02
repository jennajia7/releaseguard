variable "region" {
  type    = string
  default = "us-east-1"
}

variable "name_prefix" {
  description = "Prefix for every resource name, e.g. releaseguard (main) or releaseguard-yang (sandbox)"
  type        = string
}

variable "lab_role_name" {
  description = "Existing IAM role used by all Lambdas and ECS tasks (Learner Lab cannot create roles)"
  type        = string
  default     = "LabRole"
}

variable "enable_nat" {
  description = "NAT gateway for worker egress. Bills hourly; workers cannot pull images or reach the test API without it."
  type        = bool
  default     = true
}

variable "enable_interface_endpoints" {
  description = "ECR and CloudWatch Logs interface endpoints, so the SAST worker runs with no NAT and no internet route (decision 010)"
  type        = bool
  default     = false
}

variable "max_scan_minutes" {
  type    = number
  default = 15
}

variable "fail_on" {
  description = "Lowest severity that makes a scan FAIL: HIGH or MEDIUM"
  type        = string
  default     = "HIGH"
  validation {
    condition     = contains(["HIGH", "MEDIUM"], var.fail_on)
    error_message = "fail_on must be HIGH or MEDIUM."
  }
}

variable "github_token_secret_name" {
  description = "Secrets Manager secret with the GitHub token for commit statuses (created with the AWS CLI, see README)"
  type        = string
  default     = ""
}

variable "alert_email" {
  description = "Email for pentest FAIL/WARNING alerts (confirm the subscription email after apply). Empty: no subscriber."
  type        = string
  default     = ""
}

variable "alarm_topic_arn" {
  description = "SNS topic that CloudWatch alarms notify (the notify module's topic once it exists). Empty: no notifications."
  type        = string
  default     = ""
}
