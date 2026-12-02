locals {
  workers = {
    sast = {
      cpu    = 512
      memory = 1024
    }
    pentest = {
      cpu    = 1024
      memory = 2048
    }
  }
}

resource "aws_ecr_repository" "worker" {
  for_each             = local.workers
  name                 = "${var.name_prefix}-${each.key}-worker"
  image_tag_mutability = "MUTABLE"
  force_delete         = true

  image_scanning_configuration {
    scan_on_push = true
  }
}

resource "aws_ecs_cluster" "main" {
  name = "${var.name_prefix}-cluster"

  setting {
    name  = "containerInsights"
    value = "enabled"
  }
}

resource "aws_cloudwatch_log_group" "worker" {
  for_each          = local.workers
  name              = "/releaseguard/${var.name_prefix}/${each.key}-worker"
  retention_in_days = 14
}

# Workers only make outbound calls; nothing ever connects to them. One security group per worker (decision 011):
# - sast scans untrusted uploaded code, so with interface endpoints it may reach AWS services only (VPC endpoints
#   and the S3/DynamoDB prefix lists), never the internet, even when the VPC has a NAT gateway.
# - pentest must reach the approved test API, so it may make HTTPS calls anywhere; the worker itself enforces
#   the target allowlist and never follows redirects.
resource "aws_security_group" "worker" {
  for_each    = local.workers
  name        = "${var.name_prefix}-${each.key}-worker-sg"
  description = each.key == "sast" ? "SAST worker: no inbound, outbound HTTPS to AWS services only" : "Pentest worker: no inbound, outbound HTTPS only"
  vpc_id      = var.vpc_id
}

moved {
  from = aws_security_group.worker
  to   = aws_security_group.worker["sast"]
}

resource "aws_vpc_security_group_egress_rule" "sast_vpc" {
  count             = var.sast_endpoints_only ? 1 : 0
  security_group_id = aws_security_group.worker["sast"].id
  description       = "Interface VPC endpoints (ECR, CloudWatch Logs)"
  cidr_ipv4         = var.vpc_cidr
  ip_protocol       = "tcp"
  from_port         = 443
  to_port           = 443
}

resource "aws_vpc_security_group_egress_rule" "sast_gateway" {
  count             = var.sast_endpoints_only ? length(var.gateway_prefix_list_ids) : 0
  security_group_id = aws_security_group.worker["sast"].id
  description       = "S3 and DynamoDB gateway endpoints"
  prefix_list_id    = var.gateway_prefix_list_ids[count.index]
  ip_protocol       = "tcp"
  from_port         = 443
  to_port           = 443
}

# Without interface endpoints, ECR and CloudWatch Logs are reached through the NAT gateway.
resource "aws_vpc_security_group_egress_rule" "worker_https" {
  for_each          = var.sast_endpoints_only ? toset(["pentest"]) : toset(keys(local.workers))
  security_group_id = aws_security_group.worker[each.key].id
  description       = each.key == "pentest" ? "AWS services and the approved test API" : "AWS services through the NAT gateway"
  cidr_ipv4         = "0.0.0.0/0"
  ip_protocol       = "tcp"
  from_port         = 443
  to_port           = 443
}

# Per-job values (JOB_ID, SCAN_TYPE, SOURCE_KEY, TARGET_ID) are passed by the dispatcher as overrides.
resource "aws_ecs_task_definition" "worker" {
  for_each                 = local.workers
  family                   = "${var.name_prefix}-${each.key}-worker"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = each.value.cpu
  memory                   = each.value.memory
  execution_role_arn       = var.task_role_arn
  task_role_arn            = var.task_role_arn

  runtime_platform {
    operating_system_family = "LINUX"
    cpu_architecture        = "X86_64"
  }

  container_definitions = jsonencode([{
    name      = "worker"
    image     = "${aws_ecr_repository.worker[each.key].repository_url}:latest"
    essential = true
    environment = [
      { name = "JOBS_TABLE", value = var.jobs_table_name },
      { name = "ARTIFACTS_BUCKET", value = var.artifacts_bucket_name },
      { name = "APPROVED_TARGETS", value = var.approved_targets_json },
      { name = "MAX_SCAN_MINUTES", value = tostring(var.max_scan_minutes) },
      { name = "FAIL_ON", value = var.fail_on },
      { name = "AWS_REGION", value = var.region },
    ]
    logConfiguration = {
      logDriver = "awslogs"
      options = {
        awslogs-group         = aws_cloudwatch_log_group.worker[each.key].name
        awslogs-region        = var.region
        awslogs-stream-prefix = "job"
      }
    }
  }])
}
