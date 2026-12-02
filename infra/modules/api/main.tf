# REST API with an API key. Routes: docs/contracts/api.md. Every route proxies to one Lambda handler.

locals {
  # "<METHOD> <path>" => handler name in var.functions
  routes = {
    "POST /uploads"             = "createUpload"
    "GET /targets"              = "listTargets"
    "POST /scans"               = "createScan"
    "GET /scans"                = "listScans"
    "GET /scans/{jobId}"        = "getScan"
    "GET /scans/{jobId}/report" = "getReport"
    "GET /commits/{sha}"        = "listScans"
  }

  route_list = [for key, fn in local.routes : {
    key    = key
    method = split(" ", key)[0]
    path   = split(" ", key)[1]
    fn     = fn
  }]

  resource_ids = {
    "/uploads"              = aws_api_gateway_resource.uploads.id
    "/targets"              = aws_api_gateway_resource.targets.id
    "/scans"                = aws_api_gateway_resource.scans.id
    "/scans/{jobId}"        = aws_api_gateway_resource.scan.id
    "/scans/{jobId}/report" = aws_api_gateway_resource.report.id
    "/commits/{sha}"        = aws_api_gateway_resource.commit.id
  }
}

resource "aws_api_gateway_rest_api" "main" {
  name = "${var.name_prefix}-api"
  endpoint_configuration {
    types = ["REGIONAL"]
  }
}

# --- resources (path tree) ---

resource "aws_api_gateway_resource" "uploads" {
  rest_api_id = aws_api_gateway_rest_api.main.id
  parent_id   = aws_api_gateway_rest_api.main.root_resource_id
  path_part   = "uploads"
}

resource "aws_api_gateway_resource" "targets" {
  rest_api_id = aws_api_gateway_rest_api.main.id
  parent_id   = aws_api_gateway_rest_api.main.root_resource_id
  path_part   = "targets"
}

resource "aws_api_gateway_resource" "scans" {
  rest_api_id = aws_api_gateway_rest_api.main.id
  parent_id   = aws_api_gateway_rest_api.main.root_resource_id
  path_part   = "scans"
}

resource "aws_api_gateway_resource" "scan" {
  rest_api_id = aws_api_gateway_rest_api.main.id
  parent_id   = aws_api_gateway_resource.scans.id
  path_part   = "{jobId}"
}

resource "aws_api_gateway_resource" "report" {
  rest_api_id = aws_api_gateway_rest_api.main.id
  parent_id   = aws_api_gateway_resource.scan.id
  path_part   = "report"
}

resource "aws_api_gateway_resource" "commits" {
  rest_api_id = aws_api_gateway_rest_api.main.id
  parent_id   = aws_api_gateway_rest_api.main.root_resource_id
  path_part   = "commits"
}

resource "aws_api_gateway_resource" "commit" {
  rest_api_id = aws_api_gateway_rest_api.main.id
  parent_id   = aws_api_gateway_resource.commits.id
  path_part   = "{sha}"
}

# --- routes -> Lambda ---

resource "aws_api_gateway_method" "route" {
  for_each         = { for r in local.route_list : r.key => r }
  rest_api_id      = aws_api_gateway_rest_api.main.id
  resource_id      = local.resource_ids[each.value.path]
  http_method      = each.value.method
  authorization    = "NONE"
  api_key_required = true
}

resource "aws_api_gateway_integration" "route" {
  for_each                = { for r in local.route_list : r.key => r }
  rest_api_id             = aws_api_gateway_rest_api.main.id
  resource_id             = local.resource_ids[each.value.path]
  http_method             = aws_api_gateway_method.route[each.key].http_method
  type                    = "AWS_PROXY"
  integration_http_method = "POST"
  uri                     = var.functions[each.value.fn].invoke_arn
}

resource "aws_lambda_permission" "route" {
  for_each      = { for r in local.route_list : r.key => r }
  statement_id  = "AllowApiGateway-${each.value.method}-${replace(replace(trimprefix(each.value.path, "/"), "/[{}]/", ""), "/", "-")}"
  action        = "lambda:InvokeFunction"
  function_name = var.functions[each.value.fn].function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_api_gateway_rest_api.main.execution_arn}/*/${each.value.method}${replace(each.value.path, "/{[^}]+}/", "*")}"
}

moved {
  from = aws_api_gateway_method.uploads_post
  to   = aws_api_gateway_method.route["POST /uploads"]
}

moved {
  from = aws_api_gateway_integration.uploads_post
  to   = aws_api_gateway_integration.route["POST /uploads"]
}

# --- CORS preflight for the dashboard (browsers send OPTIONS without the API key) ---

resource "aws_api_gateway_method" "options" {
  for_each      = local.resource_ids
  rest_api_id   = aws_api_gateway_rest_api.main.id
  resource_id   = each.value
  http_method   = "OPTIONS"
  authorization = "NONE"
}

resource "aws_api_gateway_integration" "options" {
  for_each          = local.resource_ids
  rest_api_id       = aws_api_gateway_rest_api.main.id
  resource_id       = each.value
  http_method       = aws_api_gateway_method.options[each.key].http_method
  type              = "MOCK"
  request_templates = { "application/json" = "{\"statusCode\": 200}" }
}

resource "aws_api_gateway_method_response" "options" {
  for_each    = local.resource_ids
  rest_api_id = aws_api_gateway_rest_api.main.id
  resource_id = each.value
  http_method = aws_api_gateway_method.options[each.key].http_method
  status_code = "200"
  response_parameters = {
    "method.response.header.Access-Control-Allow-Origin"  = true
    "method.response.header.Access-Control-Allow-Methods" = true
    "method.response.header.Access-Control-Allow-Headers" = true
  }
}

resource "aws_api_gateway_integration_response" "options" {
  for_each    = local.resource_ids
  rest_api_id = aws_api_gateway_rest_api.main.id
  resource_id = each.value
  http_method = aws_api_gateway_method.options[each.key].http_method
  status_code = aws_api_gateway_method_response.options[each.key].status_code
  response_parameters = {
    "method.response.header.Access-Control-Allow-Origin"  = "'*'"
    "method.response.header.Access-Control-Allow-Methods" = "'GET,POST,OPTIONS'"
    "method.response.header.Access-Control-Allow-Headers" = "'content-type,x-api-key'"
  }
  depends_on = [aws_api_gateway_integration.options]
}

# --- deployment ---

resource "aws_api_gateway_deployment" "main" {
  rest_api_id = aws_api_gateway_rest_api.main.id
  # Hash only the settings we write. Hashing whole resources pulled in attributes AWS fills in after
  # apply, so every plan wanted a new deployment even when nothing changed.
  triggers = {
    redeploy = sha1(jsonencode([
      local.routes,
      [for k, i in aws_api_gateway_integration.route : [k, i.uri]],
      keys(aws_api_gateway_integration_response.options),
      values(aws_api_gateway_integration_response.options)[*].response_parameters,
    ]))
  }
  lifecycle {
    create_before_destroy = true
  }
  depends_on = [aws_api_gateway_integration.route, aws_api_gateway_integration_response.options]
}

resource "aws_api_gateway_stage" "v1" {
  rest_api_id   = aws_api_gateway_rest_api.main.id
  deployment_id = aws_api_gateway_deployment.main.id
  stage_name    = "v1"
}

# The API key also gates 4xx/5xx from API Gateway itself; return CORS headers on those so the dashboard can
# show the error instead of a generic CORS failure.
resource "aws_api_gateway_gateway_response" "cors" {
  for_each      = toset(["DEFAULT_4XX", "DEFAULT_5XX"])
  rest_api_id   = aws_api_gateway_rest_api.main.id
  response_type = each.key
  response_parameters = {
    "gatewayresponse.header.Access-Control-Allow-Origin"  = "'*'"
    "gatewayresponse.header.Access-Control-Allow-Headers" = "'content-type,x-api-key'"
  }
  # API Gateway's own default body; stated here so plans do not keep removing it.
  response_templates = {
    "application/json" = "{\"message\":$context.error.messageString}"
  }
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

# The dashboard has its own key and usage plan, so its traffic is metered and throttled apart from CI.
# Only the dashboard site Lambda holds this key (decision 012); browsers never see it.
resource "aws_api_gateway_api_key" "dashboard" {
  name = "${var.name_prefix}-dashboard"
}

resource "aws_api_gateway_usage_plan" "dashboard" {
  name = "${var.name_prefix}-dashboard"
  api_stages {
    api_id = aws_api_gateway_rest_api.main.id
    stage  = aws_api_gateway_stage.v1.stage_name
  }
  throttle_settings {
    rate_limit  = 10
    burst_limit = 20
  }
  quota_settings {
    limit  = 20000
    period = "DAY"
  }
}

resource "aws_api_gateway_usage_plan_key" "dashboard" {
  key_id        = aws_api_gateway_api_key.dashboard.id
  key_type      = "API_KEY"
  usage_plan_id = aws_api_gateway_usage_plan.dashboard.id
}
