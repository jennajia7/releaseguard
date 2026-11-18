# Controlled test API

The **only** pentest target (decision 005 / approved-targets). The team must own and run it.

TODO (backlog: "Deploy the controlled test API"):
- A small API with a few deliberate issues ZAP can find (e.g. missing security headers, verbose errors,
  an injectable query parameter), plus an `openapi.json`.
- Host it over HTTPS (e.g. a Lambda function URL or API Gateway in the main account).
- Put its URL in `config/approved-targets.json` and record the expected ZAP findings here as ground truth.
