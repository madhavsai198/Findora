# FINDORA – System Architecture

## 1. Architectural Overview

FINDORA uses a **three-service decoupled architecture** tailored for rapid hackathon iteration, clean separation of concerns, and real AI execution:

1. **Frontend (`client/`)**: React + Vite + Tailwind CSS + `socket.io-client`
   - Handles user onboarding, the 3 reporting workflows (Register, Lost, Found), live "AI Detective Investigation" timeline, verification challenge UI, and recovery handoff UI.
2. **Core API & Realtime Gateway (`server/`)**: Node.js + Express.js + Socket.IO + Mongoose
   - Owns authentication, authorization, input validation, Cloudinary media uploads, CRUD state transitions, MongoDB persistence for core domain records, internal job dispatch to Python AI service, and Socket.IO broadcasting.
3. **AI Investigation & Orchestration Service (`ai-service/`)**: Python + FastAPI + Pydantic
   - Owns the **Central AI Orchestrator** and the **6 specialized AI Agents** (Intake, Vision, Matching, Verification, Monitoring, Recovery).
   - Performs multimodal VLM analysis, OCR, text/image embeddings, vector/hybrid scoring, dynamic challenge evaluation, and stateful workflow coordination.
4. **Data & Media Layer**:
   - **Supabase (PostgreSQL + `pgvector`)**: Primary relational document/JSONB and vector store accessed server-side via `@supabase/supabase-js` (`SUPABASE_SERVICE_ROLE_KEY`).
   - **Cloudinary**: Cloud image hosting, automatic resizing/optimization, and private/authenticated asset delivery for sensitive verification photos.

---

## 2. High-Level System Diagram

```mermaid
flowchart LR
    User["User Browser (React + Vite + Tailwind)"]
    API["Node.js + Express API & Socket.IO Gateway"]
    Cloud["Cloudinary (Image Storage & Transforms)"]
    AI["Python + FastAPI AI Service (Central Orchestrator + 6 Agents)"]
    DB[("MongoDB (Shared Domain & Investigation Store)")]
    VLM["External Multimodal LLM / Embedding APIs (e.g., Gemini + Local Embeddings)"]

    User -- "REST (HTTPS / JSON / Multipart)" --> API
    User <-- "WebSocket (Socket.IO Live Events)" --> API
    API -- "Upload / Signed URLs" --> Cloud
    API -- "Read / Write Domain Docs" --> DB
    API -- "Internal HTTP (X-Internal-Secret)" --> AI
    AI -- "Webhook Callbacks (Step Progress & Results)" --> API
    AI -- "Read / Write Embeddings, Logs & Investigations" --> DB
    AI -- "Inference Calls" --> VLM
```

---

## 3. Proposed Monorepo Folder Structure

```text
prompt-war-x/
├── client/                          # React + Vite + Tailwind CSS
│   ├── public/
│   ├── src/
│   │   ├── api/                     # Axios/fetch REST clients & Socket.IO client
│   │   ├── components/              # Reusable UI (ImageUploader, AgentTimeline, MatchCard)
│   │   ├── context/                 # AuthContext, SocketContext
│   │   ├── pages/
│   │   │   ├── Dashboard.tsx
│   │   │   ├── RegisterItemPage.tsx
│   │   │   ├── ReportLostPage.tsx
│   │   │   ├── ReportFoundPage.tsx
│   │   │   ├── InvestigationDetailPage.tsx
│   │   │   └── RecoveryHandoffPage.tsx
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── package.json
│   └── vite.config.ts
│
├── server/                          # Node.js + Express + Socket.IO
│   ├── src/
│   │   ├── config/                  # env, db, cloudinary, socket
│   │   ├── middleware/              # authJwt, internalAuth, upload, rateLimit, errorHandler
│   │   ├── models/                  # Mongoose models (User, RegisteredItem, Report, Match, etc.)
│   │   ├── routes/                  # /auth, /items, /reports, /matches, /recovery, /internal
│   │   ├── controllers/             # Request handlers & response shaping
│   │   ├── services/                # aiClient.js, cloudinaryService.js, socketEmitter.js
│   │   ├── validators/              # Zod schemas
│   │   ├── app.js
│   │   └── server.js
│   └── package.json
│
├── ai-service/                      # Python + FastAPI Multi-Agent Engine
│   ├── app/
│   │   ├── main.py                  # FastAPI entrypoint & healthchecks
│   │   ├── config.py                # Pydantic settings
│   │   ├── db.py                    # Motor / PyMongo async client
│   │   ├── schemas/                 # Typed request/response & agent I/O contracts
│   │   ├── orchestrator/
│   │   │   ├── engine.py            # Central AI Orchestrator state machine
│   │   │   ├── events.py            # Event types & workflow graphs
│   │   │   └── callbacks.py         # Async progress emitter to Express /internal/ai-events
│   │   ├── agents/
│   │   │   ├── intake_agent.py
│   │   │   ├── vision_agent.py
│   │   │   ├── matching_agent.py
│   │   │   ├── verification_agent.py
│   │   │   ├── monitoring_agent.py
│   │   │   └── recovery_agent.py
│   │   ├── providers/               # VLM/LLM client, embedding client, OCR/fallback helpers
│   │   └── routers/                 # /orchestrate, /verify, /monitor, /recovery
│   ├── tests/
│   └── requirements.txt
│
├── docs/ (or root *.md files)
└── .gitignore
```

---

## 4. Inter-Service Communication Flow

### 4.1 Frontend ↔ Node.js Backend
- **REST over HTTPS/JSON** for mutations and queries (`POST /api/reports/lost`, `GET /api/investigations/:id`, etc.).
- **Multipart Upload** (`multipart/form-data`) sent to Express (`multer` memory buffer), validated for MIME/magic bytes/size, then streamed to Cloudinary before creating the report.
- **Socket.IO** persistent connection authenticated via JWT in handshake (`socket.handshake.auth.token`). Users join private rooms (`user:<userId>`) and case rooms (`investigation:<investigationId>`).

### 4.2 Node.js Backend ↔ Python AI Service
- **Non-blocking Async Trigger Pattern:**
  1. Express persists the `Item` / `Report` and an initial `Investigation` record (`status: "QUEUED"`), immediately returns `202 Accepted` (or `201 Created` with `investigationId`) to the React client so the UI transitions immediately to the live investigation view.
  2. Express dispatches an authenticated `POST http://localhost:8000/api/v1/orchestrate/event` request with an `X-Internal-Secret` HMAC/shared-token header and `idempotencyKey`.
  3. Python FastAPI validates the payload with Pydantic, executes the Orchestrator pipeline asynchronously (`asyncio` background task or bounded worker queue), and reads/writes AI artifacts (embeddings, extracted attributes, match candidates, agent execution logs) in MongoDB.
  4. As each agent finishes a step, Python sends a signed callback (`POST http://localhost:5000/api/internal/ai-events`) to Express.
  5. Express updates high-level state if needed and emits the corresponding Socket.IO event (`agent:step`, `match:candidates`, `verification:challenge`, etc.) to subscribed clients.

### 4.3 Why Both Services Share MongoDB (with Clear Ownership Boundaries)
- **Decision:** Node.js owns `users`, `registered_items`, `reports` (core user fields), `recovery_sessions`, and `notifications`. Python owns `item_ai_profiles` (extracted clues & embeddings), `agent_runs`, and writes `matches` / `verifications` / `monitoring_watches` via well-defined schema contracts.
- **Alternative Considered:** Funneling every single DB read/write from Python back through Express REST APIs.
- **Trade-off:** Direct MongoDB access from Python (`motor` / `pymongo`) avoids excessive HTTP serialization overhead when scanning candidate embeddings during matching, while keeping Express as the single public-facing API gateway and Socket.IO broadcaster.

---

## 5. Key Architectural Decisions & Trade-Offs

| Decision | Chosen Approach | Alternative | Rationale & Hackathon Trade-off |
|---|---|---|---|
| **Backend Split (Node + Python)** | Express for API/Auth/Sockets + FastAPI for AI | All-Python backend or All-Node backend | Directly honors the target stack; gives Node ecosystem ease for Socket.IO/Cloudinary and Python ecosystem strength for FastAPI/Pydantic/AI pipelines. |
| **Vector Similarity Search** | Store float embeddings in MongoDB; compute cosine similarity in Python over pre-filtered candidates | Dedicated vector DB (Pinecone/Qdrant/Milvus) | For hackathon scale (hundreds to low thousands of items), metadata pre-filter (`category`, `status`, geo-window) + NumPy vectorized cosine similarity is zero-infra, `< 20 ms`, and works on free MongoDB Atlas M0 without requiring paid Atlas Vector indexes. Can swap to Atlas `$vectorSearch` later with zero API changes. |
| **Image Storage** | Server-mediated Cloudinary upload (Express validates → Cloudinary) | Direct browser upload to Cloudinary or local disk | Server-mediated upload allows strict file validation, EXIF stripping, and keeps API secrets off the client. Cloudinary free tier handles 25 GB easily. |
| **Async Orchestration** | FastAPI `asyncio` tasks + MongoDB persisted state + HTTP callbacks | Celery + Redis + RabbitMQ | Avoids operating Redis/RabbitMQ brokers locally on Windows during a hackathon while preserving real async step tracking and crash-recoverable state in MongoDB. |
| **Monitoring Sweeps** | Event-driven re-matching + Python APScheduler interval job | External cron / Kafka event streaming | Re-matching happens *immediately* on every new `LOST`/`FOUND` event, plus a lightweight periodic sweep every 5 minutes for stale/unmatched reminders. |

---

## 6. Missing Dependencies & Configuration Checklist (Pre-Implementation)

Before writing code, the following must be provisioned:
1. **MongoDB Connection:** Create a free MongoDB Atlas cluster (or install MongoDB Community Server locally) and obtain `MONGO_URI`.
2. **Cloudinary Account:** Obtain `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`.
3. **AI Provider Key:** Obtain `GEMINI_API_KEY` (or OpenAI-compatible key) for multimodal Vision + Intake structured extraction + semantic verification judging. Optionally install lightweight local embedding dependencies (`sentence-transformers` / `numpy`) or use provider embeddings (`text-embedding-004`).
4. **Python Virtual Environment:** Create `ai-service/.venv` using `python -m venv .venv` and install via `.venv\Scripts\python.exe -m pip install ...` (since bare `pip` is not on `PATH`).
5. **Git Initialization:** Run `git init` and add a `.gitignore` covering `node_modules/`, `.venv/`, `.env`, and upload temp directories.
