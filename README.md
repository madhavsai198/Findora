# FINDORA — AI-Powered Lost & Found Detective

**Initial Campus Deployment:** NIAT – Institute of Advanced Technologies  
**Operating Modes:** Campus-Wide Lost & Found (`event_id = null`) + Simultaneous Multi-Event Lost & Found (`event_id != null`)

Findora is a privacy-first Lost & Found investigation, matching, verification, and safe handoff platform. Designed for **NIAT – Institute of Advanced Technologies** and architected with a multi-campus database schema (`campuses`), it supports expansion to additional colleges and organizations without rewriting core workflows.

---

## Architecture Overview

1. **Frontend (`client/`)** — React 19, Vite 6, TypeScript, Tailwind CSS v4, React Router v7, Socket.IO Client
   - Public pages (`/`, `/about`, `/how-it-works`, `/login`, `/register`, `/forgot-password`)
   - Protected user pages (`/dashboard`, `/register-item`, `/report-lost`, `/report-found`, `/lost-items`, `/found-items`, `/items/:id`, `/my-reports`, `/investigations`, `/verification/:matchId`, `/recovery`, `/notifications`, `/profile`)
   - Protected admin pages (`/admin`, `/admin/users`, `/admin/reports`, `/admin/reviews`, `/admin/events-locations`)
2. **Main Backend (`server/`)** — Node.js, Express 5, Supabase JS (`@supabase/supabase-js`), JWT + `bcryptjs`, Zod, Multer, Cloudinary, Socket.IO
   - Communicates exclusively with Supabase PostgreSQL, Cloudinary media storage, and the Python AI service over internal HTTP (`X-Internal-Secret`).
3. **Python AI Service (`ai-service/`)** — FastAPI on port `8000` (`/api/v1`)
   - Google Gemini integration (`google-genai`, `gemini-3.5-flash-lite`) for vision & semantic analysis and ranked candidate matching.
   - Automatic deterministic local TF-IDF / Pillow fallback (`degradedMode: true`) if Gemini is unavailable or unconfigured.
4. **Database (`server/supabase/schema.sql`)** — Supabase PostgreSQL + `pgvector`
   - Normalized tables for `campuses`, `users`, `revoked_tokens`, `events`, `event_locations`, `belongings`, `lost_reports`, `found_reports`, `matches`, `verifications`, `recoveries`, `notifications`, `audit_logs`, `duplicate_report_groups`, and `item_ai_profiles`.

---

## Security & Ownership Safeguards

- **AI Never Confirms Ownership Alone:** AI outputs are always candidate matches (`PENDING_REVIEW` / `POTENTIAL_MATCH_REQUIRES_VERIFICATION`). Users must answer non-visual ownership challenge questions or pass admin review before safe handoff coordinates or finder contact are unlocked.
- **Confidential Clues Redacted:** `finder_private_clue`, `private_proof_note`, serial hashes, and `VERIFIED_ONLY` photos are never returned in public/browse endpoints.
- **Server-Side Secrets:** `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `CLOUDINARY_API_SECRET`, `JWT_SECRET`, and `INTERNAL_API_SECRET` remain strictly server-side.
- **Image Lifecycle Cleanup:** Deleting belongings or lost/found reports deletes associated Cloudinary assets (or local fallback files).

---

## Setup & Local Development

### 1. Supabase Schema Setup

1. Open your Supabase Project Dashboard → **SQL Editor**.
2. Paste and execute the contents of [`server/supabase/schema.sql`](./server/supabase/schema.sql).
3. Verify tables (`campuses`, `users`, `events`, `event_locations`, `lost_reports`, `found_reports`, `matches`, `verifications`, `recoveries`, `notifications`, `audit_logs`, etc.) exist and `NIAT` is seeded as the default campus.

### 2. Configure Environment Variables

Copy each `.env.example` to `.env` and fill in your own credentials (never commit `.env` files):

- **`ai-service/.env`** (from [`ai-service/.env.example`](./ai-service/.env.example)):
  - `PORT=8000`
  - `GEMINI_API_KEY=<your-gemini-api-key>`
  - `INTERNAL_API_SECRET=<shared-secret-matching-server>`
- **`server/.env`** (from [`server/.env.example`](./server/.env.example)):
  - `PORT=5000`
  - `CLIENT_ORIGIN=http://localhost:5173`
  - `CAMPUS_CODE=NIAT`, `CAMPUS_NAME=NIAT`, `CAMPUS_FULL_NAME=NIAT – Institute of Advanced Technologies`
  - `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
  - `JWT_SECRET` (min 16 characters)
  - `INTERNAL_API_SECRET=<shared-secret-matching-ai-service>`
  - `AI_SERVICE_URL=http://localhost:8000/api/v1`
  - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
- **`client/.env`** (optional for local overrides, from [`client/.env.example`](./client/.env.example)):
  - `VITE_API_BASE_URL=http://localhost:5000/api/v1`
  - `VITE_SOCKET_URL=http://localhost:5000`
  - `VITE_CAMPUS_NAME=NIAT`
  - `VITE_CAMPUS_FULL_NAME=NIAT – Institute of Advanced Technologies`

### 3. Install & Start Services

```bash
# Terminal 1: Python AI Service (port 8000)
cd ai-service
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000

# Terminal 2: Node.js Main Backend (port 5000)
cd server
npm install
npm run dev

# Terminal 3: React Frontend (port 5173)
cd client
npm install
npm run dev
```

---

## Automated Tests & Build Checks

- **Node.js Backend Integration & E2E Tests** (uses the in-memory `supabaseTestAdapter` and mocked AI handler for deterministic offline runs):
  ```bash
  cd server
  npm test
  ```
- **Python FastAPI AI Service Tests** (covers health, auth, validation, fallback mode, and live Gemini when `GEMINI_API_KEY` is configured):
  ```bash
  cd ai-service
  python -m pytest -v
  ```
- **Frontend Unit & Security Guard Tests**:
  ```bash
  cd client
  npm test
  ```
- **Frontend Typecheck & Production Bundle**:
  ```bash
  cd client
  npm run build
  ```

---

## Production Deployment Guide (Vercel + Render + Supabase)

Config files are included: [`render.yaml`](./render.yaml) for Render Blueprints (`findora-ai-service` + `findora-api`) and [`client/vercel.json`](./client/vercel.json) for Vercel SPA routing.

1. **Supabase:** Run `server/supabase/schema.sql` in production Supabase.
2. **Backend & AI on Render (`render.yaml`):**
   - Connect the repository via **Render → Blueprints** (or create two Web Services for `ai-service/` and `server/`).
   - First configure `findora-ai-service` (`GEMINI_API_KEY`, `INTERNAL_API_SECRET`) and copy its `https://.../api/v1` URL.
   - Configure `findora-api` with `AI_SERVICE_URL=https://<ai-service>.onrender.com/api/v1`, the exact same `INTERNAL_API_SECRET`, Supabase credentials, Cloudinary credentials, and `CLIENT_ORIGIN=https://<your-app>.vercel.app`.
3. **Frontend on Vercel (`client/`):**
   - Import the repo in Vercel and set **Root Directory** to `client`.
   - Set `VITE_API_BASE_URL=https://<your-render-api>.onrender.com/api/v1` and `VITE_SOCKET_URL=https://<your-render-api>.onrender.com`.
   - Deploy (`client/vercel.json` handles SPA route rewrites for React Router).
4. **Post-Deploy Sync & Admin Setup:**
   - Update `CLIENT_ORIGIN` on `findora-api` in Render if your final `.vercel.app` or custom domain changed.
   - Bootstrap or sign into your admin user, change any default seeded password immediately, and manage events/desks at `/admin/events-locations`.
