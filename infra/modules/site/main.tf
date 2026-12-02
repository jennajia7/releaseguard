# Dashboard hosting without CloudFront (Learner Lab cannot create distributions; decision 012):
# private S3 bucket <- site Lambda <- HTTP API. The same Lambda proxies /api/* to the REST API with the
# dashboard API key. Files are uploaded by scripts/deploy-dashboard.sh.

data "aws_caller_identity" "current" {}

module "bucket" {
  source        = "../cli-bucket"
  name          = "${var.name_prefix}-dashboard-${data.aws_caller_identity.current.account_id}"
  region        = var.region
  force_destroy = true
}

resource "aws_s3_bucket_public_access_block" "site" {
  bucket                  = module.bucket.name
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_server_side_encryption_configuration" "site" {
  bucket = module.bucket.name
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_cloudwatch_log_group" "site" {
  name              = "/aws/lambda/${var.name_prefix}-dashboardSite"
  retention_in_days = 14
}

resource "aws_lambda_function" "site" {
  function_name    = "${var.name_prefix}-dashboardSite"
  role             = var.lambda_role_arn
  runtime          = "nodejs22.x"
  handler          = "src/handlers/dashboardSite.handler"
  filename         = var.package.path
  source_code_hash = var.package.hash
  timeout          = 15
  memory_size      = 256

  environment {
    variables = {
      SITE_BUCKET = module.bucket.name
      API_URL     = var.api_url
      API_KEY     = var.api_key
    }
  }

  depends_on = [aws_cloudwatch_log_group.site]
}

resource "aws_apigatewayv2_api" "site" {
  name          = "${var.name_prefix}-dashboard"
  protocol_type = "HTTP"
}

resource "aws_apigatewayv2_integration" "site" {
  api_id                 = aws_apigatewayv2_api.site.id
  integration_type       = "AWS_PROXY"
  integration_uri        = aws_lambda_function.site.invoke_arn
  payload_format_version = "2.0"
}

resource "aws_apigatewayv2_route" "default" {
  api_id    = aws_apigatewayv2_api.site.id
  route_key = "$default"
  target    = "integrations/${aws_apigatewayv2_integration.site.id}"
}

resource "aws_apigatewayv2_stage" "default" {
  api_id      = aws_apigatewayv2_api.site.id
  name        = "$default"
  auto_deploy = true
}

resource "aws_lambda_permission" "site" {
  statement_id  = "AllowHttpApiInvoke"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.site.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.site.execution_arn}/*"
}
