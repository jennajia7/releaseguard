variable "name_prefix" {
  type = string
}

variable "source_dir" {
  description = "targets/test-api, with node_modules installed"
  type        = string
}

variable "lambda_role_arn" {
  type = string
}
