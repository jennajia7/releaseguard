# Lambda functions and the events that trigger them. All share one package built from backend/.

data "archive_file" "backend" {
  type        = "zip"
  source_dir  = var.backend_dir
  output_path = "${path.root}/.build/backend.zip"
  excludes    = ["test", "package-lock.json"]
}

locals {
  common_env = {
    JOBS_TABLE       = var.jobs_table_name
    ARTIFACTS_BUCKET = var.artifacts_bucket_name
    APPROVED_TARGETS = var.approved_targets_json
  }

  # API handlers (one per route group; see modules/api).
  api_functions = {
    createUpload = { timeout = 10, env = {} }
    createScan   = { timeout = 10, env = { SCAN_QUEUE_URL = var.scan_queue_url } }
    listTargets  = { timeout = 10, env = {} }
    getScan      = { timeout = 10, env = {} }
    listScans    = { timeout = 10, env = {} }
    getReport    = { timeout = 10, env = {} }
  }

  functions = merge(local.api_functions, {
    sourceUploaded = {
      timeout = 30
      env     = { SCAN_QUEUE_URL = var.scan_queue_url }
    }
    dispatcher = {
      timeout = 30
      env = {
        ECS_CLUSTER             = var.ecs_cluster_arn
        SAST_TASK_DEFINITION    = var.task_definition_arns["sast"]
        PENTEST_TASK_DEFINITION = var.task_definition_arns["pentest"]
        WORKER_SUBNETS          = join(",", var.worker_subnet_ids)
        SAST_SECURITY_GROUP     = var.worker_security_group_ids["sast"]
        PENTEST_SECURITY_GROUP  = var.worker_security_group_ids["pentest"]
      }
    }
    dlqHandler = {
      timeout = 30
      env     = {}
    }
    finalizer = {
      timeout = 30
      env     = { GITHUB_TOKEN_SECRET = var.github_token_secret_name, ALERT_TOPIC_ARN = var.alert_topic_arn, DASHBOARD_URL = var.dashboard_url }
    }
    taskStateChange = {
      timeout = 30
      env     = {}
    }
    sweeper = {
      timeout = 60
      env     = { ECS_CLUSTER = var.ecs_cluster_arn, MAX_SCAN_MINUTES = tostring(var.max_scan_minutes) }
    }
  })
}

resource "aws_cloudwatch_log_group" "fn" {
  for_each          = local.functions
  name              = "/aws/lambda/${var.name_prefix}-${each.key}"
  retention_in_days = 14
}

resource "aws_lambda_function" "fn" {
  for_each         = local.functions
  function_name    = "${var.name_prefix}-${each.key}"
  role             = var.lambda_role_arn
  runtime          = "nodejs22.x"
  handler          = "src/handlers/${each.key}.handler"
  filename         = data.archive_file.backend.output_path
  source_code_hash = data.archive_file.backend.output_base64sha256
  timeout          = each.value.timeout
  memory_size      = 256

  environment {
    variables = merge(local.common_env, each.value.env)
  }

  depends_on = [aws_cloudwatch_log_group.fn]
}

# --- S3 upload -> sourceUploaded ---

resource "aws_lambda_permission" "s3_source" {
  statement_id  = "AllowS3Invoke"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.fn["sourceUploaded"].function_name
  principal     = "s3.amazonaws.com"
  source_arn    = var.artifacts_bucket_arn
}

resource "aws_s3_bucket_notification" "source" {
  bucket = var.artifacts_bucket_name

  lambda_function {
    lambda_function_arn = aws_lambda_function.fn["sourceUploaded"].arn
    events              = ["s3:ObjectCreated:*"]
    filter_prefix       = "source/github/"
    filter_suffix       = "source.zip"
  }

  depends_on = [aws_lambda_permission.s3_source]
}

# --- SQS -> dispatcher, DLQ -> dlqHandler ---

resource "aws_lambda_event_source_mapping" "scan_queue" {
  event_source_arn = var.scan_queue_arn
  function_name    = aws_lambda_function.fn["dispatcher"].arn
  batch_size       = 1
}

resource "aws_lambda_event_source_mapping" "dlq" {
  event_source_arn = var.dlq_arn
  function_name    = aws_lambda_function.fn["dlqHandler"].arn
  batch_size       = 1
}

# --- DynamoDB stream -> finalizer ---

resource "aws_lambda_event_source_mapping" "jobs_stream" {
  event_source_arn               = var.jobs_table_stream_arn
  function_name                  = aws_lambda_function.fn["finalizer"].arn
  starting_position              = "LATEST"
  batch_size                     = 10
  maximum_retry_attempts         = 3
  bisect_batch_on_function_error = true
}

# --- ECS task stopped -> taskStateChange ---

resource "aws_cloudwatch_event_rule" "task_stopped" {
  name = "${var.name_prefix}-worker-task-stopped"
  event_pattern = jsonencode({
    source      = ["aws.ecs"]
    detail-type = ["ECS Task State Change"]
    detail = {
      clusterArn = [var.ecs_cluster_arn]
      lastStatus = ["STOPPED"]
    }
  })
}

resource "aws_cloudwatch_event_target" "task_stopped" {
  rule = aws_cloudwatch_event_rule.task_stopped.name
  arn  = aws_lambda_function.fn["taskStateChange"].arn
}

resource "aws_lambda_permission" "task_stopped" {
  statement_id  = "AllowEventBridgeTaskStopped"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.fn["taskStateChange"].function_name
  principal     = "events.amazonaws.com"
  source_arn    = aws_cloudwatch_event_rule.task_stopped.arn
}

# --- schedule -> sweeper ---

resource "aws_cloudwatch_event_rule" "sweeper" {
  name                = "${var.name_prefix}-timeout-sweeper"
  schedule_expression = "rate(5 minutes)"
}

resource "aws_cloudwatch_event_target" "sweeper" {
  rule = aws_cloudwatch_event_rule.sweeper.name
  arn  = aws_lambda_function.fn["sweeper"].arn
}

resource "aws_lambda_permission" "sweeper" {
  statement_id  = "AllowEventBridgeSchedule"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.fn["sweeper"].function_name
  principal     = "events.amazonaws.com"
  source_arn    = aws_cloudwatch_event_rule.sweeper.arn
}
