# HTTP API (API Gateway + Lambda)

All routes require the header `x-api-key` (a missing or wrong key gets API Gateway's `403 {"message":"Forbidden"}`).
Bodies are JSON. Errors return `{ "error": "<message>" }`. Every route answers CORS preflight (`OPTIONS`) for the
dashboard. All routes below are deployed (`infra/modules/api`).

## `GET /targets`

Approved pentest targets for the dashboard dropdown.

```json
200 [{ "id": "team-test-api", "name": "Team test API (controlled)" }]
```

## `POST /uploads`

Returns a presigned S3 PUT URL for a source zip (valid 15 minutes). Upload with `content-type: application/zip`.

```json
request  { "repoId": "team/api", "commitSha": "a1b2..." }     // GitHub path
200      { "uploadUrl": "https://...", "sourceKey": "source/github/team/api/a1b2.../source.zip", "expiresIn": 900 }

request  {}                                                  // web path
200      { "uploadUrl": "https://...", "sourceKey": "source/web/u_<uuid>/source.zip", "expiresIn": 900 }
```

**GitHub path:** uploading to a `source/github/...` key starts a SAST scan by itself (decision 009); no
`POST /scans` call is needed. **Web path:** upload, then call `POST /scans` with the returned `sourceKey`.

## `POST /scans`

Creates a job and queues one message per scan type.

```json
request  {
  "scanType": "SAST" | "PENTEST" | "BOTH",
  "repoId": "team/api",
  "commitSha": "a1b2...",          // optional; full 40-char SHA; enables GitHub status
  "sourceKey": "source/...zip",    // required for SAST and BOTH
  "targetId": "team-test-api"      // required for PENTEST and BOTH
}
202      { "jobId": "j_01JD...", "status": "QUEUED" }
400      { "error": "targetId is not an approved target" }
```

The backend checks `targetId` against the approved list (first check; the pentest worker checks again).
Unapproved targets never create a job.

Web scans have `trigger: "web"`; use `repoId: "web"` when the upload has no repository.

## `GET /scans/{jobId}`

The job row (see [job-schema.md](job-schema.md)) without internal fields (`<scan>TaskArn`). `404` if unknown.

## `GET /scans?repoId=team/api&limit=20&nextToken=...`

Repository history, newest first (GSI `repo-history`). `limit` is 1-100 (default 20). Pass the returned
`nextToken` to get the next page; it is `null` on the last page.

```json
200 { "items": [ { "jobId": "j_...", "status": "COMPLETED", ... } ], "nextToken": "eyJ..." | null }
400 { "error": "repoId is required" }
```

## `GET /commits/{sha}`

All jobs for one commit (GSI `commit-history`), newest first, same shape as above with `nextToken: null`.
`400` unless `sha` is a full 40-character SHA.

## `GET /scans/{jobId}/report?scan=SAST|PENTEST`

`scan` may be left out when the job has one scan type; a `BOTH` job must name one.

```json
200 { "url": "https://...presigned GET...", "expiresIn": 900 }
400 { "error": "scan must be one of SAST, PENTEST" }
404 { "error": "report not available" }        // scan not finished, or it ended in ERROR
```
