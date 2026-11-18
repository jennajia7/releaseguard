output "cluster_arn" {
  value = aws_ecs_cluster.main.arn
}

output "worker_security_group_id" {
  value = aws_security_group.worker.id
}

output "task_definition_arns" {
  value = { for k, td in aws_ecs_task_definition.worker : k => td.arn }
}

output "ecr_repository_urls" {
  value = { for k, repo in aws_ecr_repository.worker : k => repo.repository_url }
}
