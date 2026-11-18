variable "name" {
  type = string
}

variable "region" {
  type = string
}

variable "force_destroy" {
  description = "Empty and delete the bucket on terraform destroy"
  type        = bool
  default     = false
}
