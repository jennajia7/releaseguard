output "api_url" {
  value = aws_api_gateway_stage.v1.invoke_url
}

output "ci_api_key" {
  value     = aws_api_gateway_api_key.ci.value
  sensitive = true
}

output "dashboard_api_key" {
  value     = aws_api_gateway_api_key.dashboard.value
  sensitive = true
}
