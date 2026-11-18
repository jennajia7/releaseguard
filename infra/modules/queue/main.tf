resource "aws_sqs_queue" "dlq" {
  name                      = "${var.name_prefix}-scan-dlq"
  message_retention_seconds = 1209600 # 14 days
}

resource "aws_sqs_queue" "scan" {
  name = "${var.name_prefix}-scan-queue"
  # Must be at least 6x the dispatcher Lambda timeout.
  visibility_timeout_seconds = var.visibility_timeout_seconds
  message_retention_seconds  = 86400

  redrive_policy = jsonencode({
    deadLetterTargetArn = aws_sqs_queue.dlq.arn
    maxReceiveCount     = var.max_receive_count
  })
}

resource "aws_sqs_queue_redrive_allow_policy" "dlq" {
  queue_url = aws_sqs_queue.dlq.id
  redrive_allow_policy = jsonencode({
    redrivePermission = "byQueue"
    sourceQueueArns   = [aws_sqs_queue.scan.arn]
  })
}
