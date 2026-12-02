output "vpc_id" {
  value = aws_vpc.main.id
}

output "private_subnet_ids" {
  value = aws_subnet.private[*].id
}

output "public_subnet_id" {
  value = aws_subnet.public_a.id
}

output "vpc_cidr" {
  value = aws_vpc.main.cidr_block
}

# Prefix lists of the S3 and DynamoDB gateway endpoints, for security group rules that allow only AWS traffic.
output "gateway_prefix_list_ids" {
  value = [for ep in aws_vpc_endpoint.gateway : ep.prefix_list_id]
}
