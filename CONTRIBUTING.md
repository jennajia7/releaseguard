# Contributing

## Daily workflow

1. Pick an issue from the project board, assign yourself, move it to **In progress**.
2. Branch from `main`: `git checkout -b <name>/<short-topic>` (e.g. `yang/dispatcher-lambda`).
3. Commit small, run `make test` and `make tf-check`.
4. Open a pull request. Fill in the template, add `Closes #<issue>`.
5. One teammate reviews and approves. The author merges (squash).

`main` is protected: no direct pushes, CI must pass, one approval required.

## Check-ins

- Daily, in the team chat: **Did / Next / Blocked** (three lines).
- Weekly 30-minute call: walk the board, demo what works, adjust the plan.
- Post blockers immediately; don't wait for the call.

## Contracts

Files in `docs/contracts/` are what lets us work in parallel. Changing one is a PR that **all three** review,
and the PR must update every component that uses it.

## Terraform rules

- Everyone shares the same code; each AWS account has its own state.
- Develop in your own Learner Lab account with your own `name_prefix`.
- Only the main-environment owner runs `apply` / `destroy` in the main account, and only from `main`.
- Paste `terraform plan` output (or a summary) into infra PRs.
- Announce in chat before any `apply` or `destroy` in the main account.
- Never change main-account resources by clicking in the console.
- Never commit `terraform.tfvars`, `backend.hcl`, state files, or credentials.

## Decisions

When the team settles a question, add `docs/decisions/NNN-short-title.md` with **Context / Decision / Reason**.

## Code style

- Backend: Node.js 22, ES modules, no runtime dependencies beyond the AWS SDK v3 bundled in Lambda.
- Workers: Node.js 22 containers that import `backend/src/shared` directly (build context is the repo root).
- Job states, verdicts, and error reasons come from `backend/src/shared/constants.js`; never hardcode the
  strings elsewhere.
