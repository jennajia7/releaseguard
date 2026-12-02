# Alert topic: the finalizer publishes pentest FAIL/WARNING results here, and the monitoring alarms can use it too.

resource "aws_sns_topic" "alerts" {
  name = "${var.name_prefix}-alerts"
}

# The address gets a "Confirm subscription" email; nothing is delivered until someone clicks it.
resource "aws_sns_topic_subscription" "email" {
  count     = var.alert_email == "" ? 0 : 1
  topic_arn = aws_sns_topic.alerts.arn
  protocol  = "email"
  endpoint  = var.alert_email
}
