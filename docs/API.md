# SkillTwin REST API

All paths below are under `/api`. JSON responses use a MongoDB `_id` for model documents and `id` for session user and attempt projections. Successful mutations return 200, create operations generally return 201, and actions with no body return 204. Errors use `{"error":"message"}`. The health endpoint reports 200 or 503 according to database connectivity.

The browser supplies its HttpOnly session cookie automatically. Non-browser clients can use a cookie jar. JSON requests require `Content-Type: application/json`. Tenant and owner are derived from the session. Use the exact `APP_ORIGIN` when including an Origin header. List routes for members, twins, library, workflows, and notifications accept `?page=1&limit=30`, capped at 100. Detail pages and chart feeds use bounded projections.

## Sessions and workspace

| Method and path | Access | Input or result |
| --- | --- | --- |
| GET /health | Public | Database connection status |
| POST /auth/register | Public | `{organization,name,email,password}` creates an organization and admin session |
| POST /auth/login | Public | `{email,password}` sets a session cookie and returns user and organization |
| GET /auth/me | Signed in | Current user and organization |
| POST /auth/logout | Signed in | Revokes the account’s current session generation |
| PATCH /organization | Admin | `{name,retentionDays}`, 0–3650 |
| PATCH /profile | Signed in | `{name,department}` |
| GET /members | Admin | Paginated members |
| POST /members | Admin | `{name,department,role,email,password}` |
| PATCH /members/:id | Admin | One or more of `role`, `active`, `department`. Deactivation removes access and preserves ownership history. |
| GET /notifications | Signed in | Own notifications, newest first |
| POST /notifications/read | Signed in | Mark own notifications as read |
| GET /analytics | Signed in | Role-scoped totals, recent contributions, coverage, activity, gaps, frequent questions, most-used workflows and progress |

Passwords require at least 12 characters and at most 72 UTF-8 bytes. Roles are `admin`, `contributor` and `learner`.

## Twins and sources

| Method and path | Access | Input or result |
| --- | --- | --- |
| GET /twins | Signed in | Authorized digital twins |
| POST /twins | Contributor or admin | `{designation,department,expertise,skills,visibility,readers}`. Admin may also supply a contributor’s `owner` ID. |
| GET /twins/:id | Authorized reader | Twin profile, authorized sources and workflows |
| PATCH /twins/:id | Owner or admin | Same editable fields as creation. Visibility is `organization` or `restricted`. |
| GET /sources | Signed in | Authorized library records and status |
| POST /sources | Owner or admin | Multipart `twin,title,description` and either `file` or written `body`. Recorder adds `recorded=true`. JSON also works for notes. |
| GET /sources/:id | Authorized reader | Source, job, extracted chunks and workflow references. Drafts require editing rights. |
| GET /sources/:id/file | Authorized reader | Private file content or short-lived S3 redirect |
| GET /sources/:id/frames/:index | Authorized reader | Captured JPEG for a zero-based frame index |
| POST /sources/:id/retry | Owner or admin | Requeue a failed job |
| PUT /sources/:id/note | Owner or admin | `{body,revision}` using `ingestRevision` from source details. Withdraws the old publication and queues a replacement. |
| POST /sources/:id/publish | Owner or admin | Publish a processed, reviewed, unflagged source and its embeddings |
| DELETE /sources/:id | Owner or admin | Delete source and dependent records. Active processing returns 409. |

Example written source:

```json
{"twin":"<twin ObjectId>","title":"Monthly review","description":"Finance closing instructions","body":"Open the ledger for the month. Compare its totals to the approved invoice register."}
```

Processing statuses are `queued`, `processing`, `review`, `published`, `failed`, and `deleting`. A saved upload can return 201 with `status: failed` if Redis was unavailable. See its processing job for details. Socket.IO emits `source:status` with `{source}` to authorized editors. Refresh the detail endpoint for current progress. The UI also polls while processing.

## Workflows, graph and questions

| Method and path | Access | Input or result |
| --- | --- | --- |
| GET /workflows | Signed in | Published and authorized draft workflows |
| POST /workflows | Owner or admin | Workflow body and `twin` ID |
| GET /workflows/:id | Authorized reader | Structured workflow details and revision |
| PUT /workflows/:id | Owner or admin | Full editable body plus current `revision`. Creates a version and returns the workflow to draft. |
| POST /workflows/:id/publish | Owner or admin | Checks source approval and sensitive content, builds graph in a transaction |
| GET /graph | Signed in | Nodes and edges from authorized published workflows, including source/workflow evidence |
| GET /chat/:twin | Authorized reader | Own sessions for this twin |
| GET /chat/:twin/:session | Session owner | Recent messages with currently authorized citations |
| POST /chat/:twin | Authorized reader | `{question,session?}` returns session ID and new messages |

Example workflow body:

```json
{
  "twin": "<twin ObjectId>",
  "title": "Review ledger totals",
  "description": "Check a reporting period",
  "tools": ["Sales ledger"],
  "prerequisites": ["Approved invoice register"],
  "steps": [{
    "key":"open", "title":"Open the ledger", "instruction":"Open the current month.",
    "expected":"The correct reporting period is visible.", "next":[],
    "choices":["Discard the ledger"], "mistake":"Using last month.",
    "troubleshooting":"Check the month selector.", "position":{"x":0,"y":0}
  }]
}
```

Each step can include `tools`, `page` (one-based), `seconds`, and `frame` (zero-based). Step array order determines training sequence. The `next` list defines graph connections and alternative follow-up steps. The editor supports dragging, connecting, selecting, and ordering steps. Double-clicking an edge removes it.

A chat reply has `text`, `answered`, and `citations`. A citation includes a title and source or workflow ID, with optional page, seconds, frame, or revision. History is scoped to its owner and twin. Missing Gemini credentials or an unavailable vector service produces an error.

## Training

| Method and path | Access | Input or result |
| --- | --- | --- |
| POST /training/assign | Admin | `{workflow,learner}` requires a published workflow the employee may access |
| GET /progress | Signed in | Own assignments, attempts, completions and best scores |
| POST /training/start | Authorized reader | `{workflow,mode}` where mode is `guided` or `assessment` |
| GET /training/attempts/:id | Attempt owner | Current task or completed result |
| POST /training/attempts/:id/hint | Attempt owner | Guided mode only. Returns a grounded hint from the current instruction. |
| POST /training/attempts/:id/answer | Attempt owner | `{number,choice}` with one-based step number and displayed action label |

Each answer advances its attempt once. Duplicate or stale submissions return 409. A completed assessment updates progress within the same transaction. Completion responses include `score`, `revision`, `finishedAt`, and personalized feedback. The client renders a printable completion certificate from this record.

## Errors

| Status | Meaning |
| --- | --- |
| 400 | Invalid input, IDs, or relationships |
| 401 | Expired or missing session, or failed login |
| 403 | Access denied or origin mismatch |
| 404 | Record missing or hidden from the caller |
| 409 | Conflict, stale revision, sensitive content, or incompatible processing state |
| 413 / 415 | Upload too large or unsupported file format |
| 429 | Request or login rate limit reached |
| 500 / 503 | Dependency failure, unconfigured provider, or server error |

