variable "name_prefix" {
  type = string
}

variable "region" {
  type = string
}

variable "lambda_role_arn" {
  type = string
}

variable "package" {
  description = "Backend Lambda zip from the functions module: { path, hash }"
  type = object({
    path = string
    hash = string
  })
}

variable "api_url" {
  type = string
}

variable "api_key" {
  type      = string
  sensitive = true
}
