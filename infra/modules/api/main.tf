# REST API with an API key. For now only POST /uploads (GitHub Actions); the dashboard routes are added here later.

resource "aws_api_gateway_rest_api" "main" {
  name = "${var.name_prefix}-api"
  endpoint_configuration {
    types = ["REGIONAL"]
  }
}

resource "aws_api_gateway_resource" "uploads" {
  rest_api_id = aws_api_gateway_rest_api.main.id
  parent_id   = aws_api_gateway_rest_api.main.root_resource_id
  path_part   = "uploads"
}

resource "aws_api_gateway_method" "uploads_post" {
  rest_api_id      = aws_api_gateway_rest_api.main.id
  resource_id      = aws_api_gateway_resource.uploads.id
  http_method      = "POST"
  authorization    = "NONE"
  api_key_required = true
}

resource "aws_api_gateway_integration" "uploads_post" {
  rest_api_id             = aws_api_gateway_rest_api.main.id
  resource_id             = aws_api_gateway_resource.uploads.id
  http_method             = aws_api_gateway_method.uploads_post.http_method
  type                    = "AWS_PROXY"
  integration_http_method = "POST"
  uri                     = var.create_upload_invoke_arn
}

resource "aws_lambda_permission" "uploads" {
  statement_id  = "AllowApiGatewayUploads"
  action        = "lambda:InvokeFunction"
  function_name = var.create_upload_function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_api_gateway_rest_api.main.execution_arn}/*/POST/uploads"
}

resource "aws_api_gateway_deployment" "main" {
  rest_api_id = aws_api_gateway_rest_api.main.id
  # Hash only the settings we write. Hashing whole resources pulled in attributes AWS fills in after
  # apply, so every plan wanted a new deployment even when nothing changed.
  triggers = {
    redeploy = sha1(jsonencode([
      aws_api_gateway_resource.uploads.path_part,
      aws_api_gateway_method.uploads_post.http_method,
      aws_api_gateway_method.uploads_post.authorization,
      aws_api_gateway_method.uploads_post.api_key_required,
      aws_api_gateway_integration.uploads_post.type,
      aws_api_gateway_integration.uploads_post.uri,
    ]))
  }
  lifecycle {
    create_before_destroy = true
  }
}

resource "aws_api_gateway_stage" "v1" {
  rest_api_id   = aws_api_gateway_rest_api.main.id
  deployment_id = aws_api_gateway_deployment.main.id
  stage_name    = "v1"
}

resource "aws_api_gateway_api_key" "ci" {
  name = "${var.name_prefix}-github-actions"
}

resource "aws_api_gateway_usage_plan" "ci" {
  name = "${var.name_prefix}-github-actions"
  api_stages {
    api_id = aws_api_gateway_rest_api.main.id
    stage  = aws_api_gateway_stage.v1.stage_name
  }
  throttle_settings {
    rate_limit  = 5
    burst_limit = 10
  }
  quota_settings {
    limit  = 1000
    period = "DAY"
  }
}

resource "aws_api_gateway_usage_plan_key" "ci" {
  key_id        = aws_api_gateway_api_key.ci.id
  key_type      = "API_KEY"
  usage_plan_id = aws_api_gateway_usage_plan.ci.id
}
