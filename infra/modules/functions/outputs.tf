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
