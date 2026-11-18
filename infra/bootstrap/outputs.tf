output "state_bucket" {
  description = "Put this in infra/backend.hcl"
  value       = module.state_bucket.name
}
