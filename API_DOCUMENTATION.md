# FINDORA – API Documentation

## 1. Conventions & Base URLs

- **Public Gateway (Node.js + Express):** `http://localhost:5000/api/v1` (proxied via Vite at `/api/v1` during frontend dev)
- **Internal AI Service (Python + FastAPI, Step 4):** `http://localhost:8000/api/v1`
- **Authentication:** Bearer JWT (`Authorization: Bearer <token>`) for protected user endpoints.
- **Success Response Envelope:**
  ```json
  {
    "success": true,
    "data": {},
    "meta": { "page": 1, "limit": 20, "total": 0, "totalPages": 1 }
  }
  ```
- **Standard Error Envelope:**
  ```json
  {
    "success": false,
    "error": {
      "code": "VALIDATION_ERROR",
      "message": "Human-readable message",
      "details": []
    }
  }
  ```

---

## 2. Implemented REST API Endpoints (Step 3 — Node.js / Express)

### 2.1 System Health, Campus Config & Multi-Event Discovery
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/health` | Public | Returns `{ status, database, provider: "supabase", campus, storage, aiService }`; returns `503` if Supabase schema is not initialized yet. |
| `GET` | `/config/campus` | Public | Returns active deployment campus (`NIAT` by default), active events, and active safe handoff locations. |
| `GET` | `/events` | Public | List active events (`?active=false` to include inactive). |
| `GET` | `/events/:id` | Public | Fetch single event details. |
| `GET` | `/locations` | Public | List active campus/event locations (`?handoffOnly=true&eventId=`). |

### 2.2 Authentication & User
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/auth/register` | Public | Register a `USER` account (role cannot be escalated from body), hashes password with bcrypt (cost 12), returns JWT + safe user JSON. |
| `POST` | `/auth/login` | Public | Verify credentials, returns JWT + safe user JSON. |
| `POST` | `/auth/forgot-password` | Public | Privacy-safe password reset request (never reveals whether email exists; logs audit event). |
| `POST` | `/auth/logout` | JWT | Revokes the active JWT in `RevokedToken` (or increments `tokenVersion` with `?allDevices=true`). |
| `GET` | `/auth/me` | JWT | Fetch authenticated user's profile and trust metrics. |
| `PATCH` | `/auth/me` | JWT | Update `name`, `campusZone`, or `phoneMasked`. |

### 2.3 Belongings (Pre-Loss Registration Vault)
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/belongings` | JWT | Register a belonging (`multipart/form-data`, up to 5 validated JPG/PNG/WebP images, max 5 MB each) + optional private proof clues. |
| `GET` | `/belongings` | JWT | Paginated list of the caller's registered belongings (`?page=&limit=&status=`). |
| `GET` | `/belongings/:id` | JWT (Owner or Admin) | Get belonging details (`403` for other users). |
| `PATCH` | `/belongings/:id` | JWT (Owner or Admin) | Update belonging fields, private proofs, or append images. |
| `DELETE` | `/belongings/:id` | JWT (Owner or Admin) | Delete belonging from vault. |

### 2.4 Lost Reports
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/lost-reports` | JWT | Create a lost report (`multipart/form-data` or JSON), upload images to Cloudinary, persist to Supabase, and run Python AI `/analyze` + `/match`. |
| `GET` | `/lost-reports` | JWT | Paginated list with search/filters (`?q=&category=&status=&eventId=&scope=EVENT|CAMPUS_WIDE`). |
| `GET` | `/lost-reports/:id` | JWT (Owner or Admin) | Get lost report details (`403` for other users). |
| `PATCH` | `/lost-reports/:id` | JWT (Owner or Admin) | Update lost report details or append images. |
| `PATCH` | `/lost-reports/:id/cancel` | JWT (Owner or Admin) | Cancel lost report (`status: "CANCELLED"`) and restore linked belonging to `REGISTERED_SAFE`. |
| `DELETE` | `/lost-reports/:id` | JWT (Owner or Admin) | Delete lost report (`409` if in recovery/resolved). |
| `POST` | `/lost-reports/:id/retry-ai` | JWT (Owner or Admin) | Retry AI analysis and matching if AI service was previously unavailable (`AI_RETRY_PENDING`). |

### 2.5 Found Reports
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/found-reports` | JWT | Create a found report (`status: "OPEN"`, `availableForFutureMatching: true`), upload images to Cloudinary, save in Supabase, and run Python AI `/analyze` + `/match`. |
| `GET` | `/found-reports` | JWT | Paginated list with search/filters (`?q=&category=&status=&eventId=&scope=EVENT|CAMPUS_WIDE`). |
| `GET` | `/found-reports/:id` | JWT (Reporter or Admin) | Get found report details (`403` for other users). |
| `PATCH` | `/found-reports/:id` | JWT (Reporter or Admin) | Update found report details or append images. |
| `PATCH` | `/found-reports/:id/withdraw` | JWT (Reporter or Admin) | Withdraw found report (`status: "WITHDRAWN"`, `availableForFutureMatching: false`). Blocked if already in recovery/resolved. |
| `DELETE` | `/found-reports/:id` | JWT (Reporter or Admin) | Delete found report (`409` if in recovery/resolved). |
| `POST` | `/found-reports/:id/retry-ai` | JWT (Reporter or Admin) | Retry AI analysis and matching for a saved found report. |

### 2.6 Matches, Verification & Recovery (Backend Structures Ready for Step 4 AI)
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/matches` | JWT | Paginated matches involving caller's lost or found items (sanitized projection: private clues never exposed). |
| `GET` | `/matches/:matchId` | JWT (Participant or Admin) | Authorized match detail view. |
| `GET` | `/matches/:matchId/status` | JWT (Participant or Admin) | Returns match status, latest verification verdict, and `recoveryUnlocked` flag. |
| `POST` | `/matches/:matchId/dismiss` | JWT (Participant or Admin) | Dismiss a candidate match (`status: "DISMISSED"`). |
| `POST` | `/verifications/initiate` | JWT (Claimant Owner or Admin) | Create non-visual verification challenge attempt (max 3 attempts). |
| `POST` | `/verifications/:verificationId/submit` | JWT (Claimant or Admin) | Submit verification answers + optional `secondaryProofNote` (`verdict: "PENDING_AI_EVALUATION"`). |
| `GET` | `/verifications/:verificationId` | JWT (Participant or Admin) | Fetch sanitized verification status (never leaks `expectedAnswerHash`). |
| `GET` | `/recovery` | JWT | List recovery sessions involving caller. |
| `POST` | `/recovery/:matchId/setup` | JWT (Participant or Admin) | Schedule handoff and generate 6-char `FND-XXXX` code (**strictly enforces** `verification.verdict === "VERIFIED"` & `neverImageOnlyChecked === true`). |
| `POST` | `/recovery/:sessionId/messages` | JWT (Participant or Admin) | Send masked relay message. |
| `POST` | `/recovery/:sessionId/confirm-handoff` | JWT (Participant or Admin) | Verify `FND-XXXX` code and complete recovery across linked reports/belongings. |

### 2.7 Notifications, Protected Media & Admin
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/notifications` | JWT | Paginated user notifications. |
| `PATCH` | `/notifications/:id/read` | JWT (Owner or Admin) | Mark notification read. |
| `PATCH` | `/notifications/read-all` | JWT | Mark all notifications read. |
| `GET` | `/media/:fileId` | JWT (Access-checked) | Serves local fallback uploaded images after checking private vault / `VERIFIED_ONLY` ownership rules. |
| `GET` | `/admin/overview` | JWT (`ADMIN`) | Platform counts (`totalUsers`, `registeredItems`, `lostReports`, `foundReports`, `pendingInvestigations`, `disputedClaims`). |
| `GET` | `/admin/reports` | JWT (`ADMIN`) | Paginated admin report management listing (`?type=ALL|LOST|FOUND`). |
| `GET` | `/admin/reviews` | JWT (`ADMIN`) | Disputed claims, AI-generated pending matches, manual verification queue, and suspected duplicate groups. |
| `POST` | `/admin/reviews/:reviewId/resolve` | JWT (`ADMIN`) | Resolve review item (`APPROVE | REJECT | ESCALATE`) with audit log entry. |
| `GET` | `/admin/matches` | JWT (`ADMIN`) | Paginated list of all AI-generated matches for moderation. |
| `POST` | `/admin/matches/:matchId/review` | JWT (`ADMIN`) | Admin review of a candidate match (`APPROVE | REJECT | ESCALATE`). |
| `GET` | `/admin/audit-logs` | JWT (`ADMIN`) | Paginated security audit log. |
| `GET` | `/admin/events` | JWT (`ADMIN`) | List all events (active & inactive). |
| `POST` | `/admin/events` | JWT (`ADMIN`) | Create a new event. |
| `PATCH` | `/admin/events/:id` | JWT (`ADMIN`) | Edit event details. |
| `PATCH` | `/admin/events/:id/status` | JWT (`ADMIN`) | Activate or deactivate an event (`{ active: boolean }`). |
| `GET` | `/admin/locations` | JWT (`ADMIN`) | List all configured locations and safe handoff desks. |
| `POST` | `/admin/locations` | JWT (`ADMIN`) | Create a campus-wide or event-specific safe handoff location. |
| `PATCH` | `/admin/locations/:id` | JWT (`ADMIN`) | Edit or enable/disable a location. |
| `DELETE` | `/admin/locations/:id` | JWT (`ADMIN`) | Remove a location. |
| `GET` | `/admin/campuses` | JWT (`ADMIN`) | List configured campus deployments. |
| `POST` | `/admin/campuses` | JWT (`ADMIN`) | Register an additional college campus deployment without code changes. |

---

## 3. Python AI Service Endpoints (`http://localhost:8000/api/v1`)

Authenticated via `X-Internal-Secret: <INTERNAL_API_SECRET>` header (except `/health`).

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| `GET` | `/health` | Public | Returns `{ service, status, geminiConfigured, aiProvider, aiProviderStatus, degradedMode, degradedReason }`. |
| `POST` | `/analyze` | `X-Internal-Secret` | Analyzes item description, category, report type, and optional image URL/base64 using Google Gemini (with honest `degradedMode: true` local heuristic fallback if Gemini is unavailable). |
| `POST` | `/match` | `X-Internal-Secret` | Compares a target report against candidate reports across category, description, color, brand, distinctive features, image similarity, and location/time; returns ranked potential matches (`requiresHumanVerification: true`). |
