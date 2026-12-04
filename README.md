# SkillTwin AI

SkillTwin is a MERN workspace for retaining professional knowledge. A contributor records a demonstration or adds a source, a worker extracts the evidence, and the contributor reviews it. Learners can ask a specific twin questions, follow source citations, and practice published workflows.

## Run the local demonstration

Use Node.js 22.12 or newer, npm, and a Chromium-based browser. The demonstration starts a loopback-only Express server and a disposable **real MongoDB replica set**. Its data disappears when the process stops. The first install or run needs internet access to obtain the MongoDB test binary.

```sh
npm ci
npm run build
npm run demo
```

Open [the local sign-in page](http://localhost:4173/login). All three accounts below use `Northstar-Demo-2026` unless you set `DEMO_PASSWORD` before starting the demo.

| Role | Email |
| --- | --- |
| Organization admin | `maya@skilltwin.example` |
| Knowledge contributor | `alex@skilltwin.example` |
| Learner | `sam@skilltwin.example` |

**Northstar Studio · Demo** contains fictional employees and human-authored sample procedures. The charts query these records. Try the quarterly access review, practice it as Sam, and compare the resulting completion rate as Maya. The demo launcher runs the API and client. Upload processing needs the separate Redis-backed worker below. Gemini chat requires Atlas Vector Search and model credentials.

## Run the full stack with Docker

1. Copy `.env.example` to `.env` (`Copy-Item .env.example .env` in PowerShell).
2. Generate a signing secret with `node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"` and put it in `JWT_SECRET`.
3. Set `APP_ORIGIN=http://localhost:4000`. Add a Gemini API key to enable extraction and embeddings. For semantic retrieval, set **COMPOSE_MONGODB_URI** to an Atlas connection string with an explicit database name. Create the vector index below.
4. Start the services.

```sh
docker compose up --build -d
docker compose logs -f api worker
```

Open [SkillTwin](http://localhost:4000). Registration creates a new organization and its first administrator. To add the separate demonstration organization, set `DEMO_PASSWORD` to at least 12 characters and run `docker compose exec api node server/seed.js`. On a fresh sample organization, add `--embed` to seed its human-authored passages with actual Gemini vectors. Repeated seeding preserves an existing demonstration organization. Ordinary registration and production startup never install sample data.

Compose provides a private MongoDB replica set, Redis with persistence, a shared uploads volume, and separate API and worker processes with FFmpeg and ffprobe. The local MongoDB image supports transactions. Atlas provides the vector search stage. Stop Compose with `docker compose down` to retain its volumes.

## Develop without Docker

Use a MongoDB replica set or Atlas, a reachable Redis instance, FFmpeg and ffprobe on the worker PATH. Set `MONGODB_URI`, `REDIS_URL`, `JWT_SECRET`, and `APP_ORIGIN=http://localhost:5173` in `.env`.

```sh
npm ci
npm run dev
```

Open [the Vite client](http://localhost:5173). Vite proxies API and Socket.IO traffic to port 4000. You can run `npm run client`, `npm run api`, and `npm run worker` separately. The production build is served from Express at the same origin as the API.

## Configuration

| Variable | Purpose |
| --- | --- |
| `PORT`, `BIND_HOST` | API listener, defaults 4000 and all interfaces. Demo binds loopback. |
| `APP_ORIGIN` | Exact browser origin, including scheme and port. Used for mutation and socket origin checks. |
| `JWT_SECRET` | At least 32 random characters. Rotating it invalidates existing sessions. |
| `MONGODB_URI` | MongoDB connection and application database. Transactions require a replica set. |
| `COMPOSE_MONGODB_URI` | Optional override for the development Compose API and worker. |
| `REDIS_URL` | BullMQ queue and real-time event transport. |
| `GEMINI_API_KEY` | Worker extraction, transcription, embeddings, assistant answers and practice hints. |
| `GEMINI_MODEL` | Multimodal structured generation model, default `gemini-3.1-flash-lite`. |
| `EMBEDDING_MODEL` | Default `gemini-embedding-2`. Query and document vectors must use the same model and 768 dimensions. Changing it requires re-indexing the corpus. |
| `VECTOR_INDEX` | The Atlas vector index name, default `knowledge_vector`. |
| `STORAGE_DRIVER` | `local` for development, `s3` for production. |
| `LOCAL_STORAGE_DIR` | Private development file directory. API and worker must share it. |
| `S3_BUCKET`, `AWS_REGION` | Private production bucket and region. AWS SDK uses the standard credential chain. Prefer workload identity. |
| `DEMO_PASSWORD` | Explicit password for persistent sample accounts. Optional override for the ephemeral demo. |
| `FFMPEG_PATH`, `FFPROBE_PATH` | Optional absolute binary paths. The container supplies both programs. |
| `BROWSER_EXECUTABLE` | Optional Chrome/Chromium executable for the browser tests. |

## MongoDB Atlas Vector Search

Create the application database and the `knowledgechunks` collection, or start the API and worker to let Mongoose initialize collections. In Atlas, create a **Vector Search** index on `knowledgechunks`, name it `knowledge_vector`, and use the `definition` object in [the index file](deploy/vector-index.json). Wait for the index to become queryable before testing chat.

For mongosh connected to the intended application database, the equivalent command is:

```javascript
db.knowledgechunks.createSearchIndex("knowledge_vector", "vectorSearch", {
  fields: [
    { type: "vector", path: "embedding", numDimensions: 768, similarity: "cosine" },
    { type: "filter", path: "org" },
    { type: "filter", path: "twin" },
    { type: "filter", path: "published" }
  ]
})
```

The service prefilters vector search by BSON organization ID, twin ID, and publication state. It rechecks the parent source before providing evidence to Gemini. Approved, manually authored workflows can also supply evidence through a scoped text index. Responses use validated verbatim extracts with links to pages, video timestamps, frames, or a specific workflow revision. Insufficient evidence returns an unanswered result. Provider failures return errors and are excluded from answered-question metrics. [MongoDB Vector Search](https://www.mongodb.com/docs/vector-search/query/aggregation-stages/vector-search-stage/) · [Gemini embeddings](https://ai.google.dev/gemini-api/docs/embeddings)

## Application flow

- **Admin** creates or deactivates employees, sets roles and access, assigns training, reviews organization metrics, and sets retention.
- **Contributor** creates a twin, captures a screen with explicit browser permission, uploads a file or note, reviews extracted evidence, edits workflows, and publishes. Restricted twins have an explicit reader list.
- **Learner** browses authorized published material, asks a twin questions, takes guided practice or an independent assessment, and prints a completion certificate.
- **Review** is separate for the supporting source and extracted workflow. Review the original, extracted evidence, and flagged credentials before publishing the source. Open the draft workflow to correct its steps and publish it. Editing a workflow creates a version and returns it to draft. Revising a written note withdraws its old evidence and queues a fresh extraction.
- **Training** snapshots the workflow revision. Correct actions are checked server-side. Guided hints use documented instructions. The assessment records best score and completion. Simulated actions have no production-system connection.
- **Coverage** awards a twin one point for published sources and one for published workflows. A department’s percentage is its points divided by twice its twin count. Training completion counts assigned learner/workflow pairs with a finished assessment.
- **Retention** uses source creation time. The worker checks hourly. Zero days retains sources indefinitely. Source deletion removes blobs, frames, chunks, derived workflows, versions, training records, graph records, and assistant messages citing that source.

## Architecture

| Location | Responsibility |
| --- | --- |
| `client/src` | React Router workspace, role-aware navigation, light/dark themes, source capture, review, training and analytics |
| `client/src/components/ui` | Local shadcn-style Radix button primitive |
| `server/app.js`, `server/index.js` | Express app, HTTP server, authentication boundary and Socket.IO transport |
| `server/routes` | REST endpoints and role-scoped requests |
| `server/models` | Eighteen Mongoose models with tenant scope, ownership, status, timestamps, and indexes |
| `server/middleware.js`, `server/validators.js` | Authentication, twin authorization, validation, error mapping, audit logging and pagination |
| `server/services` | Storage, FFmpeg, source processing, RAG, graph construction, assessment and analytics |
| `server/ai` | Gemini SDK, model configuration, structured output schemas and embeddings |
| `server/worker.js` | BullMQ ingestion, progress delivery, retry handling, retention |
| `server/tests`, `scripts/browser-test.js` | Unit, media, database/API and browser integration verification |

All application, worker, script, and test code is JavaScript. LangChain is optional in the brief. The RAG service calls the provider and MongoDB SDKs directly.

## Security and deployment

Use the supplied Dockerfile for both API and worker. [Production Compose](compose.production.yaml) uses externally managed MongoDB, Redis and S3. Set `NODE_ENV=production`, `STORAGE_DRIVER=s3`, an HTTPS `APP_ORIGIN`, private bucket settings, and the managed service URLs. Terminate TLS at a reverse proxy, pass WebSocket upgrades, and allow the 100 MB upload body limit plus multipart overhead. For multiple API replicas, enable sticky sessions for Socket.IO polling or use WebSocket-only transport and use a shared rate limiter at ingress. Set server and worker resources for expected concurrent media sizes. Worker concurrency defaults to two.

JWTs are carried in HttpOnly, SameSite=Strict cookies, with Secure enabled in production. The server checks active membership and session version on requests. The S3 identity needs object read, write, and delete permission for this application’s bucket. Reads require authorized API access before issuing a 90-second signed URL. Local blobs are outside the static document root. Configure AWS CORS for the application origin when required by your media player. Use a bucket lifecycle policy for noncurrent versions if S3 versioning is enabled.

Uploading data sends its contents to the configured Gemini service during processing. Provider Files API uploads are removed after processing. Screen capture starts only after a user action and browser permission. Microphone permission is separate. Credential screening is heuristic. Contributors must inspect the source and extracted material for secrets or personal information that automated screening misses. Correct flagged originals and resubmit before publishing.

## Verification

```sh
npm test
npm run build
npm run test:browser
docker compose --env-file .env.example config --no-env-resolution --quiet
```

The Node suite starts an isolated replica set and Express listener. It covers authentication, two-tenant isolation, restricted twin visibility, role checks, upload signatures, sensitive-content publication, missing-provider and queue failures, note revision, dependent-record deletion, workflow version conflicts, graph generation, assessment replay protection, real analytics, and logout. A media test creates a short local video and runs FFmpeg and ffprobe against it. The browser suite seeds a separate database and checks desktop and mobile workflows using Chrome or Chromium. Neither suite requires cloud credentials.

For a full service acceptance check, configure Atlas, Redis, S3 and Gemini, run both processes, and upload a short non-sensitive demonstration containing a known action. Check worker progress, original media access, timestamped evidence, workflow review, publication, a cited answer, restricted-learner denial, and deletion of the source and its vectors. These checks incur provider usage.

See [API documentation](docs/API.md) and [implementation and verification checklist](IMPLEMENTATION.md).

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Sign-in or mutations return 403 | Match `APP_ORIGIN` to the actual browser URL, including port. |
| Transaction error | Connect to a replica set. The development Compose stack initializes one. |
| Job stays queued | Check the worker, its MongoDB database and Redis URL. API and worker must share services and storage. |
| Job failed | Open its source review page for details. Check worker logs, credentials, model access and media tools. Retry after correcting the issue. |
| Chat returns a service error | Verify Gemini access and that the Atlas vector index is queryable and matches the configured index name and dimensions. |
| Chat reports insufficient evidence | Publish a relevant source and review extracted text, or publish a documented workflow. |
| Screen sharing unavailable | Use HTTPS or localhost and a browser supporting Screen Capture and MediaRecorder. |
| Browser suite cannot launch | Set `BROWSER_EXECUTABLE` to the installed Chrome/Chromium executable. |

