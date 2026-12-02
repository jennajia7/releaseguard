# push-sast / push-pentest stay out of .PHONY: make skips pattern rules (push-%) for phony targets.
.PHONY: test test-backend test-workers tf-fmt tf-check build-lambdas build-workers push-workers scan-fixture pentest-local

test: test-backend test-workers

test-backend:
	cd backend && npm test

test-workers:
	cd workers/sast && npm test
	cd workers/pentest && npm test

tf-fmt:
	terraform fmt -recursive infra

tf-check:
	terraform fmt -check -recursive infra
	cd infra/bootstrap && terraform init -backend=false -input=false >/dev/null && terraform validate
	cd infra && terraform init -backend=false -input=false >/dev/null && terraform validate

# Dependencies for the Lambda packages Terraform zips (backend/ and the test API). Run before terraform apply.
build-lambdas:
	cd backend && npm ci
	cd targets/test-api && npm ci --omit=dev

# Build context is the repo root so images can include backend/src/shared.
# Fargate runs x86_64; build for it even on Apple silicon.
build-workers:
	docker build --platform linux/amd64 -f workers/sast/Dockerfile -t releaseguard-sast .
	docker build --platform linux/amd64 -f workers/pentest/Dockerfile -t releaseguard-pentest .

# Push a worker image to this environment's ECR repository (needs Learner Lab credentials).
#   make push-sast | make push-pentest | make push-workers
push-%:
	$(eval REPO := $(shell terraform -chdir=infra output -json ecr_repository_urls | python3 -c "import json,sys;print(json.load(sys.stdin)['$*'])"))
	aws ecr get-login-password | docker login --username AWS --password-stdin $(firstword $(subst /, ,$(REPO)))
	docker build --platform linux/amd64 -f workers/$*/Dockerfile -t $(REPO):latest .
	docker push $(REPO):latest

push-workers: push-sast push-pentest

# Run the SAST worker locally against the seeded fixture (no AWS, no Docker).
scan-fixture:
	node workers/sast/src/worker.js --local fixtures/vulnerable-sample

# Run the pentest worker locally against the test API on localhost (no AWS, no Docker).
pentest-local:
	scripts/pentest-local.sh
