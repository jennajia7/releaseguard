variable "name_prefix" {
  type = string
}

variable "region" {
  type = string
}

variable "cluster_name" {
  type = string
}

variable "worker_log_group_names" {
  description = "Worker name (sast, pentest) => CloudWatch log group name"
  type        = map(string)
}

variable "function_names" {
  description = "Handler key => Lambda function name"
  type        = map(string)
}

variable "scan_queue_name" {
  type = string
}

variable "dlq_name" {
  type = string
}

variable "alarm_topic_arn" {
  description = "SNS topic for alarm notifications. Empty: alarms still change state in the console but notify no one."
  type        = string
  default     = ""
}

variable "queue_age_alarm_seconds" {
  description = "Alarm when the oldest scan request has waited this long for a worker"
  type        = number
  default     = 600
}
