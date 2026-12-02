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
  description = "Origins allowed to use presigned upload/report URLs from a browser (the dashboard)"
  type        = list(string)
}
