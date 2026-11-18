.PHONY: test test-backend test-workers tf-fmt tf-check build-workers scan-fixture

test: test-backend test-workers

test-backend:
	cd backend && npm test

test-workers:
	python3 -m unittest discover -s workers -p "test_*.py"

tf-fmt:
	terraform fmt -recursive infra

tf-check:
	terraform fmt -check -recursive infra
	cd infra/bootstrap && terraform init -backend=false -input=false >/dev/null && terraform validate
	cd infra && terraform init -backend=false -input=false >/dev/null && terraform validate

# Build context is the repo root so images can include workers/common and config/.
build-workers:
	docker build -f workers/sast/Dockerfile -t releaseguard-sast .
	docker build -f workers/pentest/Dockerfile -t releaseguard-pentest .

# Run the SAST worker locally against the seeded fixture (no AWS needed).
scan-fixture: build-workers
	docker run --rm -v "$(PWD)/fixtures/vulnerable-sample:/src:ro" releaseguard-sast --local /src
