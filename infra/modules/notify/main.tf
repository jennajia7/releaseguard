# Alert topic: the finalizer publishes pentest FAIL/WARNING results here, and the monitoring alarms can use it too.

resource "aws_sns_topic" "alerts" {
  name = "${var.name_prefix}-alerts"
}

# Each address gets a "Confirm subscription" email; nothing is delivered to it until someone clicks the link.
resource "aws_sns_topic_subscription" "email" {
  for_each  = toset(var.alert_emails)
  topic_arn = aws_sns_topic.alerts.arn
  protocol  = "email"
  endpoint  = each.value
}
