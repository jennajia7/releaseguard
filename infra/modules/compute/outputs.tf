output "cluster_arn" {
  value = aws_ecs_cluster.main.arn
}

output "worker_security_group_ids" {
  value = { for k, sg in aws_security_group.worker : k => sg.id }
}

output "task_definition_arns" {
  value = { for k, td in aws_ecs_task_definition.worker : k => td.arn }
}

output "ecr_repository_urls" {
  value = { for k, repo in aws_ecr_repository.worker : k => repo.repository_url }
}

output "cluster_name" {
  value = aws_ecs_cluster.main.name
}

output "worker_log_group_names" {
  value = { for k, lg in aws_cloudwatch_log_group.worker : k => lg.name }
}
