output "function_names" {
  value = { for k, fn in aws_lambda_function.fn : k => fn.function_name }
}

output "create_upload_invoke_arn" {
  value = aws_lambda_function.fn["createUpload"].invoke_arn
}

output "create_upload_function_name" {
  value = aws_lambda_function.fn["createUpload"].function_name
}
