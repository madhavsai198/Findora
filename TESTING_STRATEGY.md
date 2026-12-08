# FINDORA – Testing Strategy

## 1. Testing Philosophy

For a college hackathon project built incrementally, testing focuses on **high-leverage verification**:
- Guaranteeing that the **5 reporting orders** and **anti-image-only verification gate** work reliably.
- Ensuring strict **privacy boundaries** (private clues never leak in API responses).
- Validating real AI service contracts, plus deterministic tests using recorded/fixture inputs for CI/offline runs without burning API quota on every unit test.

---

## 2. Test Pyramid & Tooling

| Layer | Target | Recommended Tools |
|---|---|---|
| **Python AI Unit & Contract Tests** | Pydantic schemas, hybrid matching math, temporal window edge cases, verification scoring policy (`neverImageOnlyChecked`), orchestrator state machine | `pytest`, `pytest-asyncio`, `httpx` (FastAPI `TestClient`) |
| **Node.js Backend Integration Tests** | Auth, Zod validation, Cloudinary upload mock/stub, RBAC & private-field redaction, internal callback security, Socket.IO emission | `vitest` or `jest`, `supertest`, `mongodb-memory-server` |
| **End-to-End (E2E) Scenario Tests** | Full flow across React + Express + FastAPI + MongoDB for all 5 reporting orders | Playwright (Phase 3) or scripted API + Socket.IO E2E harness |

---

## 3. Critical Test Scenarios (Must Pass Before Demo)

### 3.1 Reporting Order & Unified Engine Tests
1. **Register → Lost → Found:** Register laptop with serial last-4 `"9912"` and hidden sticker clue; mark lost; submit found report with matching photo & description → assert match created, clues preserved, verification passes only when sticker/serial answered.
2. **Lost → Found (Delayed Discovery):** Submit lost report (`AWAITING_MATCH`), verify `MonitoringWatch` created; 10 seconds later submit matching found report → assert Monitoring Agent triggers match and Socket.IO emits `match:found` to owner.
3. **Found → Lost (Reverse Chronological Order):** Submit found report at `T=10:00` with hidden finder note `"red keychain inside pocket"`; submit lost report at `T=14:00` stating `"lost around 09:30"` (or even unknown time) → assert `spatioTemporalScore` does **not** zero out the match and Matching Agent ranks it accurately.
4. **Never Registered (`Lost` ↔ `Found`):** Submit unregistered lost report + found report → assert full pipeline succeeds without requiring `registered_items`.
5. **Multiple Possible Matches (`1 ↔ N`):** Seed 3 similar black backpacks (`Found A`, `Found B`, `Found C`) → assert Matching returns ranked top-3 with `ambiguityGroupSize >= 2`, and Verification isolates the true owner using interior contents clue.

### 3.2 Security & Verification Invariant Tests
6. **Image-Only Rejection Check:** Submit high visual similarity (`0.95`) candidate where claimant fails/skips hidden text verification questions → assert `verdict != "VERIFIED"` and `POST /recovery/:matchId/setup` returns `403 Forbidden`.
7. **Privacy Leak Prevention:** Fetch `GET /reports/:foundId` and `GET /matches/:matchId` as an unverified claimant → assert `privateDetails.notes`, `serialNumberHash`, and finder email/phone are completely absent from JSON payload.
8. **Attempt Limit Enforcement:** Submit 3 wrong verification answers → assert 4th attempt returns `429` / locked status and flags for moderator review.
9. **Internal Auth Guard:** Call `POST /api/internal/ai-events` or FastAPI `/api/v1/orchestrate/event` without `X-Internal-Secret` → assert `401 Unauthorized`.

### 3.3 Resilience & Degraded Mode Tests
10. **AI Provider Failure Fallback:** Simulate LLM timeout in `ai-service` → assert Orchestrator marks `degradedMode: true`, writes `agent_runs` with `status: "DEGRADED"`, uses deterministic fallback, and Express/UI remain responsive without crashing.
11. **Handoff Confirmation Code Flow:** Complete verification, create recovery session, test wrong handoff code (`400 Bad Request`), then test valid code (`200 OK`) → assert `Report`, `RecoverySession`, and `MonitoringWatch` all transition to `COMPLETED` / `RESOLVED`.
