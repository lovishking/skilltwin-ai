# Implementation and verification

The React/Vite client and Express API share one origin in a built deployment. MongoDB stores tenant-owned records. BullMQ runs extraction separately from request handling. Documents, frames, and recordings stay private behind authorization checks.

| Phase | Implemented | Local verification |
| --- | --- | --- |
| 1. Workspace | Organizations, registration, login, JWT cookies, role checks, employees, responsive shell | Browser login and navigation, separate organizations, restricted readers and learner write denial |
| 2. Knowledge capture | Digital twins, screen recorder, note and file uploads, protected local and S3 storage adapters | Browser capture controls, MIME mismatch rejection, authorized note retrieval and cross-tenant denial |
| 3. AI processing | Queue, FFmpeg, Gemini transcription and extraction, embedding storage, vector retrieval, cited chat and real-time status | Genuine FFmpeg frame and audio extraction, missing-key worker failure, unavailable-queue handling, source review and deletion |
| 4. Workflows and graph | Manual and generated drafts, visual editing, optimistic revisions, evidence links, graph persistence and browsing | Browser-created workflow, publication, version conflict, persisted graph nodes and visual rendering |
| 5. Training and analytics | Guided and assessment modes, assignment, hints, score history, certificates, gaps and aggregates | Browser assessment through certificate, duplicate-answer rejection, stored progress and recalculated completion |
| 6. Delivery | Seeded demonstration, production build, Dockerfile, local and managed-services Compose configurations, API reference, installation and verification instructions | Production build, MongoDB/API tests, browser suite, FFmpeg test, Compose configuration parsing |

## Service acceptance still required

- Perform an interactive screen capture after granting browser permission on the target device.
- Run the API and worker with Redis to verify live job dispatch, retry timing and Socket.IO updates across processes.
- Configure Gemini and Atlas Vector Search to verify a real upload-to-cited-answer cycle. Seeded procedures are explicitly human-authored examples.
- Exercise signed S3 access, object deletion, and container startup in the target deployment. Docker Desktop's engine was unavailable during local verification.

The automated checks span multiple phases after the client and API were integrated. The local tests use real disposable MongoDB replica sets and synthetic test inputs.

