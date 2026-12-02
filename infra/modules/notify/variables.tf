variable "name_prefix" {
  type = string
}

variable "alert_emails" {
  description = "Emails subscribed to the alert topic. Empty: the topic exists but has no subscribers."
  type        = list(string)
}
