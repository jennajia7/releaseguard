output "url" {
  description = "https://<id>.execute-api.<region>.amazonaws.com (no trailing slash)"
  value       = aws_apigatewayv2_api.test_api.api_endpoint
}

output "function_name" {
  value = aws_lambda_function.test_api.function_name
}
