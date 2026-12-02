variable "name_prefix" {
  type = string
}

variable "functions" {
  description = "API handler Lambdas from the functions module: { <handler> = { invoke_arn, function_name } }"
  type = map(object({
    invoke_arn    = string
    function_name = string
  }))
}
