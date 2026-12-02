variable "name_prefix" {
  type = string
}

variable "alert_email" {
  description = "Email subscribed to the alert topic. Empty: the topic exists but has no subscribers."
  type        = string
}
