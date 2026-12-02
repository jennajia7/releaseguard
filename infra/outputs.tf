output "vpc_id" {
  value = module.network.vpc_id
}

output "private_subnet_ids" {
  value = module.network.private_subnet_ids
}

output "jobs_table_name" {
  value = module.data.jobs_table_name
}

output "jobs_table_stream_arn" {
  value = module.data.jobs_table_stream_arn
}

output "artifacts_bucket_name" {
  value = module.data.artifacts_bucket_name
}

output "scan_queue_url" {
  value = module.queue.scan_queue_url
}

output "scan_dlq_url" {
  value = module.queue.dlq_url
}

output "ecs_cluster_arn" {
  value = module.compute.cluster_arn
}

output "worker_security_group_ids" {
  value = module.compute.worker_security_group_ids
}

output "task_definition_arns" {
  value = module.compute.task_definition_arns
}

output "ecr_repository_urls" {
  value = module.compute.ecr_repository_urls
}

output "api_url" {
  value = module.api.api_url
}

output "ci_api_key" {
  description = "terraform output -raw ci_api_key"
  value       = module.api.ci_api_key
  sensitive   = true
}

output "function_names" {
  value = module.functions.function_names
}

output "alert_topic_arn" {
  value = module.notify.topic_arn
}

output "monitoring_dashboard_url" {
  value = module.monitoring.dashboard_url
}

output "test_api_url" {
  description = "The deployed test API (approved pentest target team-test-api)"
  value       = module.target.url
}

output "dashboard_url" {
  value = module.site.url
}

output "dashboard_bucket_name" {
  value = module.site.bucket_name
}
