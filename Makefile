.PHONY: test test-backend test-workers tf-fmt tf-check build-workers push-sast scan-fixture

test: test-backend test-workers

test-backend:
	cd backend && npm test

test-workers:
	cd workers/sast && npm test
	python3 -m unittest discover -s workers -p "test_*.py"

tf-fmt:
	terraform fmt -recursive infra

tf-check:
	terraform fmt -check -recursive infra
	cd infra/bootstrap && terraform init -backend=false -input=false >/dev/null && terraform validate
	cd infra && terraform init -backend=false -input=false >/dev/null && terraform validate

# Build context is the repo root so images can include workers/common and config/.
# Fargate runs x86_64; build for it even on Apple silicon.
build-workers:
	docker build --platform linux/amd64 -f workers/sast/Dockerfile -t releaseguard-sast .
	docker build --platform linux/amd64 -f workers/pentest/Dockerfile -t releaseguard-pentest .

# Push the SAST image to this environment's ECR repository (needs Learner Lab credentials).
push-sast:
	$(eval REPO := $(shell terraform -chdir=infra output -json ecr_repository_urls | python3 -c "import json,sys;print(json.load(sys.stdin)['sast'])"))
	aws ecr get-login-password | docker login --username AWS --password-stdin $(firstword $(subst /, ,$(REPO)))
	docker build --platform linux/amd64 -f workers/sast/Dockerfile -t $(REPO):latest .
	docker push $(REPO):latest

# Run the SAST worker locally against the seeded fixture (no AWS, no Docker).
scan-fixture:
	node workers/sast/src/worker.js --local fixtures/vulnerable-sample
