# One CloudWatch dashboard for the whole scan pipeline, plus alarms for the failures someone has to act on.
# Everything here reads metrics and logs the other modules already produce; nothing is added to the scan path.

locals {
  alarm_actions = var.alarm_topic_arn == "" ? [] : [var.alarm_topic_arn]

  # Metric name per worker, e.g. SastWorkerErrors.
  worker_error_metrics = { for k, _ in var.worker_log_group_names : k => "${title(k)}WorkerErrors" }

  lambda_log_group_names = [for fn in values(var.function_names) : "/aws/lambda/${fn}"]

  # Logs Insights: "SOURCE 'a' | SOURCE 'b'"
  worker_sources = join(" | ", [for lg in values(var.worker_log_group_names) : "SOURCE '${lg}'"])
  all_sources    = join(" | ", [for lg in concat(values(var.worker_log_group_names), local.lambda_log_group_names) : "SOURCE '${lg}'"])

  # Backend and SAST worker log {"level":"error"}; the pentest worker logs {"event":"ERROR"}.
  error_filter = "filter level = 'error' or event = 'ERROR'"
}

# --- Worker errors as metrics ---

resource "aws_cloudwatch_log_metric_filter" "worker_errors" {
  for_each       = var.worker_log_group_names
  name           = "${var.name_prefix}-${each.key}-worker-errors"
  log_group_name = each.value
  pattern        = "{ ($.level = \"error\") || ($.event = \"ERROR\") }"

  metric_transformation {
    namespace     = "ReleaseGuard"
    name          = local.worker_error_metrics[each.key]
    value         = "1"
    default_value = "0"
  }
}

# --- Alarms ---

# A message in the DLQ is a scan request that failed dispatch three times.
resource "aws_cloudwatch_metric_alarm" "dlq_not_empty" {
  alarm_name          = "${var.name_prefix}-scan-dlq-not-empty"
  alarm_description   = "Scan requests landed in the DLQ; dlqHandler marks them ERROR, check dispatcher logs."
  namespace           = "AWS/SQS"
  metric_name         = "ApproximateNumberOfMessagesVisible"
  dimensions          = { QueueName = var.dlq_name }
  statistic           = "Maximum"
  period              = 300
  evaluation_periods  = 1
  threshold           = 0
  comparison_operator = "GreaterThanThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = local.alarm_actions
  ok_actions          = local.alarm_actions
}

resource "aws_cloudwatch_metric_alarm" "queue_stuck" {
  alarm_name          = "${var.name_prefix}-scan-queue-stuck"
  alarm_description   = "Oldest scan request has waited over ${var.queue_age_alarm_seconds}s; the dispatcher may be failing or throttled."
  namespace           = "AWS/SQS"
  metric_name         = "ApproximateAgeOfOldestMessage"
  dimensions          = { QueueName = var.scan_queue_name }
  statistic           = "Maximum"
  period              = 300
  evaluation_periods  = 1
  threshold           = var.queue_age_alarm_seconds
  comparison_operator = "GreaterThanThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = local.alarm_actions
  ok_actions          = local.alarm_actions
}

resource "aws_cloudwatch_metric_alarm" "lambda_errors" {
  for_each            = var.function_names
  alarm_name          = "${each.value}-errors"
  alarm_description   = "Lambda ${each.key} threw an error. Logs: /aws/lambda/${each.value}"
  namespace           = "AWS/Lambda"
  metric_name         = "Errors"
  dimensions          = { FunctionName = each.value }
  statistic           = "Sum"
  period              = 300
  evaluation_periods  = 1
  threshold           = 0
  comparison_operator = "GreaterThanThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = local.alarm_actions
  ok_actions          = local.alarm_actions
}

resource "aws_cloudwatch_metric_alarm" "worker_errors" {
  for_each            = var.worker_log_group_names
  alarm_name          = "${var.name_prefix}-${each.key}-worker-errors"
  alarm_description   = "The ${each.key} worker logged an error. Logs: ${each.value}"
  namespace           = "ReleaseGuard"
  metric_name         = local.worker_error_metrics[each.key]
  statistic           = "Sum"
  period              = 300
  evaluation_periods  = 1
  threshold           = 0
  comparison_operator = "GreaterThanThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = local.alarm_actions
  ok_actions          = local.alarm_actions

  depends_on = [aws_cloudwatch_log_metric_filter.worker_errors]
}

# --- Dashboard ---

resource "aws_cloudwatch_dashboard" "main" {
  dashboard_name = "${var.name_prefix}-pipeline"

  dashboard_body = jsonencode({
    widgets = [
      {
        type   = "alarm"
        x      = 0
        y      = 0
        width  = 24
        height = 3
        properties = {
          title = "Alarms"
          alarms = concat(
            [aws_cloudwatch_metric_alarm.dlq_not_empty.arn, aws_cloudwatch_metric_alarm.queue_stuck.arn],
            [for a in aws_cloudwatch_metric_alarm.worker_errors : a.arn],
            [for a in aws_cloudwatch_metric_alarm.lambda_errors : a.arn],
          )
        }
      },

      # Row 1: is work flowing?
      {
        type   = "metric"
        x      = 0
        y      = 3
        width  = 8
        height = 6
        properties = {
          title  = "Scan queue"
          region = var.region
          view   = "timeSeries"
          stat   = "Maximum"
          period = 60
          metrics = [
            ["AWS/SQS", "ApproximateNumberOfMessagesVisible", "QueueName", var.scan_queue_name, { label = "Waiting" }],
            ["AWS/SQS", "ApproximateNumberOfMessagesNotVisible", "QueueName", var.scan_queue_name, { label = "Being dispatched" }],
            ["AWS/SQS", "ApproximateNumberOfMessagesVisible", "QueueName", var.dlq_name, { label = "In DLQ" }],
          ]
        }
      },
      {
        type   = "metric"
        x      = 8
        y      = 3
        width  = 8
        height = 6
        properties = {
          title  = "Fargate tasks running"
          region = var.region
          view   = "timeSeries"
          stat   = "Maximum"
          period = 60
          metrics = [
            ["ECS/ContainerInsights", "TaskCount", "ClusterName", var.cluster_name, { label = "Tasks" }],
          ]
        }
      },
      {
        type   = "metric"
        x      = 16
        y      = 3
        width  = 8
        height = 6
        properties = {
          title  = "Worker CPU / memory used"
          region = var.region
          view   = "timeSeries"
          stat   = "Average"
          period = 60
          # concat, not flatten: flatten is recursive and would also split each metric row into strings.
          metrics = concat(
            [for k, _ in var.worker_log_group_names :
            ["ECS/ContainerInsights", "CpuUtilized", "ClusterName", var.cluster_name, "TaskDefinitionFamily", "${var.name_prefix}-${k}-worker", { label = "${k} CPU units" }]],
            [for k, _ in var.worker_log_group_names :
            ["ECS/ContainerInsights", "MemoryUtilized", "ClusterName", var.cluster_name, "TaskDefinitionFamily", "${var.name_prefix}-${k}-worker", { label = "${k} memory MiB", yAxis = "right" }]],
          )
        }
      },

      # Row 2: how long do scans take? (EMF metrics from finalizer.js and the SAST worker)
      {
        type   = "metric"
        x      = 0
        y      = 9
        width  = 12
        height = 6
        properties = {
          title  = "End-to-end latency (request to final verdict)"
          region = var.region
          view   = "timeSeries"
          period = 300
          metrics = [
            ["ReleaseGuard", "EndToEndLatency", "Trigger", "web", { stat = "p50", label = "web p50" }],
            ["ReleaseGuard", "EndToEndLatency", "Trigger", "web", { stat = "Maximum", label = "web max" }],
            ["ReleaseGuard", "EndToEndLatency", "Trigger", "github", { stat = "p50", label = "github p50" }],
            ["ReleaseGuard", "EndToEndLatency", "Trigger", "github", { stat = "Maximum", label = "github max" }],
          ]
          yAxis = { left = { label = "ms", showUnits = false } }
        }
      },
      {
        type   = "metric"
        x      = 12
        y      = 9
        width  = 12
        height = 6
        properties = {
          title  = "Worker errors"
          region = var.region
          view   = "timeSeries"
          stat   = "Sum"
          period = 300
          metrics = [
            for k, m in local.worker_error_metrics : ["ReleaseGuard", m, { label = k }]
          ]
        }
      },

      # Row 3: Lambdas
      {
        type   = "metric"
        x      = 0
        y      = 15
        width  = 12
        height = 6
        properties = {
          title   = "Lambda errors"
          region  = var.region
          view    = "timeSeries"
          stat    = "Sum"
          period  = 300
          metrics = [for k, fn in var.function_names : ["AWS/Lambda", "Errors", "FunctionName", fn, { label = k }]]
        }
      },
      {
        type   = "metric"
        x      = 12
        y      = 15
        width  = 12
        height = 6
        properties = {
          title   = "Lambda invocations"
          region  = var.region
          view    = "timeSeries"
          stat    = "Sum"
          period  = 300
          metrics = [for k, fn in var.function_names : ["AWS/Lambda", "Invocations", "FunctionName", fn, { label = k }]]
        }
      },

      # Row 4: logs, newest first
      {
        type   = "log"
        x      = 0
        y      = 21
        width  = 24
        height = 6
        properties = {
          title  = "Recent errors (workers and Lambdas)"
          region = var.region
          view   = "table"
          query  = "${local.all_sources} | fields @timestamp, @log, jobId, msg, event, message, error | ${local.error_filter} | sort @timestamp desc | limit 50"
        }
      },
      {
        type   = "log"
        x      = 0
        y      = 27
        width  = 24
        height = 6
        properties = {
          title  = "Recent worker activity"
          region = var.region
          view   = "table"
          query  = "${local.worker_sources} | fields @timestamp, @log, jobId, coalesce(msg, event) as what, verdict, durationMs | filter ispresent(jobId) | sort @timestamp desc | limit 50"
        }
      },
    ]
  })
}
