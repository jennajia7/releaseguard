output "url" {
  description = "Dashboard URL: https://<id>.execute-api.<region>.amazonaws.com"
  value       = aws_apigatewayv2_api.site.api_endpoint
}

output "bucket_name" {
  value = module.bucket.name
}

output "function_name" {
  value = aws_lambda_function.site.function_name
}
