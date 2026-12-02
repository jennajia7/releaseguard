# The team's controlled, deliberately vulnerable test API (targets/test-api): the only approved pentest target.
# Lambda behind an HTTP API, so the pentest worker reaches it over HTTPS on an execute-api host we own.
# Run `make build-lambdas` first so targets/test-api/node_modules exists.

data "archive_file" "test_api" {
  type        = "zip"
  source_dir  = var.source_dir
  output_path = "${path.root}/.build/test-api.zip"
  excludes    = ["local.js", "package-lock.json"]
}

resource "aws_cloudwatch_log_group" "test_api" {
  name              = "/aws/lambda/${var.name_prefix}-test-api"
  retention_in_days = 7
}

resource "aws_lambda_function" "test_api" {
  function_name    = "${var.name_prefix}-test-api"
  role             = var.lambda_role_arn
  runtime          = "nodejs22.x"
  handler          = "lambda.handler"
  filename         = data.archive_file.test_api.output_path
  source_code_hash = data.archive_file.test_api.output_base64sha256
  timeout          = 10
  memory_size      = 256

  depends_on = [aws_cloudwatch_log_group.test_api]
}

resource "aws_apigatewayv2_api" "test_api" {
  name          = "${var.name_prefix}-test-api"
  protocol_type = "HTTP"
}

resource "aws_apigatewayv2_integration" "test_api" {
  api_id                 = aws_apigatewayv2_api.test_api.id
  integration_type       = "AWS_PROXY"
  integration_uri        = aws_lambda_function.test_api.invoke_arn
  payload_format_version = "2.0"
}

resource "aws_apigatewayv2_route" "default" {
  api_id    = aws_apigatewayv2_api.test_api.id
  route_key = "$default"
  target    = "integrations/${aws_apigatewayv2_integration.test_api.id}"
}

resource "aws_apigatewayv2_stage" "default" {
  api_id      = aws_apigatewayv2_api.test_api.id
  name        = "$default"
  auto_deploy = true
}

resource "aws_lambda_permission" "test_api" {
  statement_id  = "AllowHttpApiInvoke"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.test_api.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.test_api.execution_arn}/*"
}
