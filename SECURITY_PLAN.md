# FINDORA – Security, Privacy & Failure-Handling Plan

## 1. Threat Model & Core Privacy Risks

Lost & Found systems handle uniquely sensitive real-world risks:
1. **Fraudulent Claims (Social Engineering / Guessing):** Bad actors browsing found items and falsely claiming laptops, wallets, or IDs.
2. **Verification Clue Leakage:** Exposing finder notes or owner serial numbers in API responses or public UI cards, letting attackers copy the answers.
3. **PII Exposure in Photos:** Uploaded photos of wallets, student IDs, credit cards, boarding passes, or phone lockscreens exposing personal data.
4. **Stalking / Unsafe Meetups:** Revealing home addresses, phone numbers, or forcing private one-on-one meetups with strangers.
5. **Abuse / Spam / AI Cost Exhaustion:** Flooding report endpoints or brute-forcing verification questions.

---

## 2. Security & Privacy Controls

### 2.1 Authentication & Authorization
- **Password Security:** `bcrypt` (cost factor 12) for password hashing; never log or return `passwordHash`.
- **JWT Sessions:** Short-lived signed JWT (`HS256` or `RS256` with strong env secret), verified on every protected REST route and Socket.IO handshake.
- **Resource-Level Ownership Checks:**
  - `registered_items` are strictly readable/editable only by `ownerId`.
  - `privateDetails` and `privateProof` subdocuments are stripped by explicit Mongoose `.select()` / DTO projection helpers in Express unless the caller is the record creator or an authorized moderator.
  - `RecoverySession` is accessible only after `verification.verdict == "VERIFIED"` and only to `(ownerId, finderId)`.
- **Service-to-Service Security:** FastAPI binds to localhost/internal network and rejects any request missing a valid `X-Internal-Secret` header; Express callback `/api/internal/ai-events` enforces the same verification.

### 2.2 Verification Anti-Fraud & "Never Image-Only" Policy
- **Architectural Enforcement:** `POST /recovery/:matchId/setup` checks `verifications.verdict === "VERIFIED"` AND `verifications.neverImageOnlyChecked === true` in the database—even if a client tries to forge a match status.
- **Attempt Throttling:** Maximum **3 verification attempts** per `(matchId, claimantUserId)` before locking the claim and escalating to `MODERATOR` review + incrementing `falseClaimStrikes` on repeated rejections.
- **Hidden Ground Truth Isolation:** `challenges` returned to the claimant contain only `challengeId` and `question`—never `expectedAnswer`, `sourceBasis` details, or `rationale` until after evaluation (and even then, rationales avoid leaking raw secrets on `REJECTED` verdicts).

### 2.3 Media Upload & PII Protection
- **Upload Validation:** Accept only `image/jpeg`, `image/png`, `image/webp`; enforce max 5 MB per file and max 5 files per report; verify MIME + magic bytes server-side before uploading to Cloudinary.
- **EXIF Metadata Stripping:** Strip camera GPS/EXIF metadata during Cloudinary ingestion (`flags: "strip_profile"` or sharp preprocessing) so a user's home coordinates aren't leaked through a reference photo.
- **PII Flagging:** When Vision Agent detects an ID card, bank card, or readable sensitive document (`piiDetected: true`), Express marks image `visibility: "VERIFIED_ONLY"` and serves a blurred Cloudinary transformation (`e_blur:1200`) in general candidate previews.

### 2.4 Safe Recovery & Masked Communication
- **No Raw Contact Sharing:** Phone numbers and emails are never exposed by default; communication flows through the `RecoverySession` masked chat relay.
- **Safe-Zone Preference:** Recovery Agent prioritizes staffed campus desks (`CAMPUS_SECURITY`, `LIBRARY_DESK`) over isolated meetups.
- **Handoff Confirmation Code:** A 6-character code (`FND-XXXX`) is generated for the owner and hashed (`SHA-256`) in MongoDB; recovery only completes when the finder/desk enters the matching code.

### 2.5 API Rate Limiting & Input Validation
- **Validation:** Every Express route validates body/params/query using **Zod** schemas; FastAPI validates all payloads using **Pydantic v2**; reject unknown fields.
- **Rate Limits (`express-rate-limit`):**
  - Auth routes: 10 req / 15 min per IP.
  - Report submission: 15 req / hour per user.
  - Verification submission: 5 req / 15 min per user.

---

## 3. Failure-Handling & Resilience Matrix

| Failure Scenario | Detection | Mitigation & User Experience |
|---|---|---|
| **External LLM / VLM API Timeout or 429 Quota** | HTTP timeout (`12 s`) / status `429` in `ai-service/providers` | Exponential backoff (1 retry after `1.5 s`). If still unavailable, switch cleanly to **degraded mode** (regex/keyword attribute extraction + local/cached embedding fallback), log `status: "DEGRADED"` in `agent_runs`, and notify UI that deep AI vision will auto-retry during the next Monitoring sweep. |
| **Python AI Service Temporarily Down** | Express `aiClient` connection refused / 5xx | Express still saves the user's report in MongoDB (`status: "QUEUED_FOR_AI"`), returns `202` with a clear status banner, and queues a lightweight retry timer so user submissions are never lost. |
| **Cloudinary Upload Failure** | Cloudinary SDK error / timeout | Return clear `502` validation message before creating an incomplete report, or allow text-only submission if photos are optional (Lost/Register) while letting user retry upload. |
| **MongoDB Transient Connection Drop** | Mongoose / Motor disconnect event | Connection pooling + retry logic; `/health` reports `degraded` until DB reconnects. |
| **Socket.IO Disconnect on Client** | Client reconnect event | Frontend automatically reconnects, rejoins rooms, and fetches `GET /investigations/:id` to reconcile any missed timeline events. |
| **Duplicate / Double-Click Submissions** | `idempotencyKey` / `requestId` check | Orchestrator checks if an active run for `(entityId, eventType)` already succeeded within the last 30 seconds and skips duplicate work. |
