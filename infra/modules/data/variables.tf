variable "region" {
  type = string
}

variable "name_prefix" {
  type = string
}

variable "source_retention_days" {
  type    = number
  default = 14
}

variable "cors_allowed_origins" {
  description = "TODO: restrict to the CloudFront domain once the frontend module exists"
  type        = list(string)
  default     = ["*"]
}
