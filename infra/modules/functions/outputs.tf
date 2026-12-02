output "function_names" {
  value = { for k, fn in aws_lambda_function.fn : k => fn.function_name }
}

output "api_functions" {
  description = "API handler Lambdas: { <handler> = { invoke_arn, function_name } }"
  value = {
    for k in keys(local.api_functions) : k => {
      invoke_arn    = aws_lambda_function.fn[k].invoke_arn
      function_name = aws_lambda_function.fn[k].function_name
    }
  }
}

output "package" {
  description = "The backend Lambda zip, for functions defined outside this module (the dashboard site)"
  value = {
    path = data.archive_file.backend.output_path
    hash = data.archive_file.backend.output_base64sha256
  }
}
