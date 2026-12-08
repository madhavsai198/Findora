# FINDORA – AI Agent & Central Orchestrator Design

## 1. Core Engineering Principles (No Fake Agents)

1. **Real Stateful Execution, Not Mocked Theater:** Every agent is an executable Python module in `ai-service/app/agents/` with strict Pydantic input/output contracts, deterministic database side effects, and real model calls (multimodal LLM/VLM + embeddings + structured scoring).
2. **Real Inter-Agent Data Flow via Orchestrator:** Agents do not "chat" with vague prose. The **Central AI Orchestrator** passes a typed `InvestigationContext` state object, persists each agent's structured `AgentResult` to MongoDB (`item_ai_profiles`, `matches`, `verifications`, `agent_runs`), and routes downstream steps based on explicit outcomes and confidence thresholds.
3. **Explicit Degraded Mode (Never Disguised as AI):** If an external AI API (e.g., Gemini) is unreachable or rate-limited during a demo, the provider layer raises a handled fallback flag (`degradedMode: true`), uses deterministic rule/keyword/TF-IDF extraction where possible, and logs `"modelUsed": "rule-fallback"` in `agent_runs` so behavior is always honest and observable.
4. **Hard Invariant — Never Image-Only Verification:** Visual similarity from the Vision/Matching agents can *surface a candidate*, never *approve ownership*. Ownership requires passing the Verification Agent's non-public knowledge/proof challenge.

---

## 2. Central AI Orchestrator (`orchestrator/engine.py`)

### 2.1 Responsibilities
- Accepts typed trigger events (`ITEM_REGISTERED`, `LOST_REPORTED`, `FOUND_REPORTED`, `REPORT_UPDATED`, `VERIFY_SUBMITTED`, `SWEEP_TICK`).
- Enforces **idempotency** (using `requestId` / `investigationId` + stage lock) so duplicate triggers do not spawn conflicting runs.
- Coordinates **parallel** and **sequential** agent stages:
  - Runs **Intake Agent** and **Vision Agent** concurrently (`asyncio.gather`) when both text and photos are present, then merges their outputs into `item_ai_profiles`.
  - Routes `LOST_REPORTED` and `FOUND_REPORTED` into **Matching Agent**.
  - On `ITEM_REGISTERED`, builds the AI profile and runs a lightweight reverse-check against *existing open `FOUND` reports* (alerting the owner privately if a strong pre-existing match exists) without making the registered item searchable to strangers.
  - Registers or updates **Monitoring Agent** watches when no verified match closes the case.
  - Hands off to **Verification Agent** when a user initiates a claim on a candidate match.
  - Hands off to **Recovery Agent** only after `verdict == "VERIFIED"`.
- Emits real-time stage callbacks (`POST /api/internal/ai-events`) to Node.js/Express after every step so the user watches the investigation progress live via Socket.IO.

### 2.2 Orchestration Graph by Trigger Event

```mermaid
flowchart TD
    Trigger["Trigger Event (REGISTER / LOST / FOUND)"] --> Orchestrator["Central AI Orchestrator"]
    Orchestrator --> Parallel["Parallel Feature Extraction"]
    Parallel --> Intake["1. Intake Agent (Text & Clues)"]
    Parallel --> Vision["2. Vision Agent (Photos, OCR, Embeddings, PII)"]
    Intake --> Merge["Merge -> item_ai_profiles"]
    Vision --> Merge
    Merge --> MatchDecision{"Workflow?"}
    MatchDecision -- "REGISTER" --> RegCheck["Matching Agent (Silent check vs OPEN FOUND)"]
    MatchDecision -- "LOST or FOUND" --> Matching["3. Matching Agent (Hybrid Multi-Signal Ranker)"]
    RegCheck --> Monitor["5. Monitoring Agent (Create/Update Watch)"]
    Matching --> HasCandidates{"Matches >= Threshold?"}
    HasCandidates -- "No" --> Monitor
    HasCandidates -- "Yes (1 or Multiple)" --> Notify["Notify Owner/Reporter + Keep Watch Active"]
    Notify --> Claim["Owner Initiates Claim"]
    Claim --> Verify["4. Verification Agent (Dynamic Challenge & Judge)"]
    Verify -- "VERIFIED" --> Recovery["6. Recovery Agent (Safe Handoff & Code)"]
    Verify -- "NEEDS_REVIEW / REJECTED" --> Escalate["Hold / Escalate / Try Next Candidate"]
```

---

## 3. Detailed Design of the Six AI Agents

### 3.1 Intake Agent (`intake_agent.py`)
- **Role:** Converts messy human descriptions across Register, Lost, and Found forms into normalized structured attributes and canonical search text.
- **Inputs:** Raw `title`, `category`, `description`, `location`, `eventTimeStart/End`, optional `registeredItem` baseline, optional `privateDetails`.
- **Execution:**
  1. Calls structured-output LLM (JSON schema enforced via Pydantic) to normalize `brand`, `model`, `colors`, `materials`, `distinguishingMarks`, `condition`.
  2. Separates **publicly matchable descriptors** from **sensitive verification clues** (ensuring private notes are tagged for Verification Agent use only and never placed into `canonicalSummary` if they are secret answers).
  3. Checks completeness: identifies missing high-value clues (e.g., `"electronics item missing brand/model or case color"`) and produces up to 2 optional clarifying tips.
  4. Generates a 768-dim **text semantic embedding** of `canonicalSummary`.
- **Outputs:** `IntakeOutput` (`extractedAttributes`, `canonicalSummary`, `textEmbedding`, `clarificationPrompts`, `verificationSeeds`).

### 3.2 Vision Agent (`vision_agent.py`)
- **Role:** Extracts visual intelligence from uploaded photographs while safeguarding privacy.
- **Inputs:** Cloudinary image URLs for the item/report.
- **Execution:**
  1. **Multimodal VLM Inspection:** Identifies object class, brand logos, colors, surface wear/scratches, accessories in frame (e.g., keychain, case, sticker), and **OCR text** (model numbers, name tags, engraved initials).
  2. **PII / Sensitive Document Detection:** Flags faces, government IDs, student ID barcodes, credit/debit cards, or readable full serial plates (`piiDetected: true`, `sensitiveRegions`) so the backend restricts public thumbnail visibility (`visibility: "VERIFIED_ONLY"` or blurred preview).
  3. **Visual Embedding:** Generates image embedding vector(s) (e.g., CLIP `ViT-B/32` locally or multimodal embedding API) + perceptual/quality score (rejects/flags pitch-black or severely blurred images).
- **Outputs:** `VisionOutput` (`visualLabels`, `ocrTokens`, `visibleMarks`, `imageEmbeddings`, `piiDetected`, `qualityScore`).

### 3.3 Matching Agent (`matching_agent.py`)
- **Role:** Performs hybrid candidate retrieval and multi-signal ranking across **all reporting orders** (including 1-to-many ambiguous matches).
- **Inputs:** Target `ItemAIProfile` + opposite-side pool (`LOST` + `REGISTERED_ITEM` when a `FOUND` item arrives; `FOUND` when a `LOST` or `REGISTER` item arrives).
- **Execution (Two-Stage Retrieval + Scoring):**
  1. **Stage 1 — Candidate Pre-Filter (MongoDB):** Filter active opposite-side records matching compatible `category` (or adjacent category fallback when confidence is low), excluding closed/resolved items and self-matches (`same userId`).
  2. **Stage 2 — Hybrid Multi-Signal Scoring:** For each candidate, compute:
     - `attributeScore` (weight `0.30`): Brand/model exact & fuzzy match, color overlap, material/OCR token overlap.
     - `textSemanticScore` (weight `0.30`): Cosine similarity of `textEmbedding` vectors.
     - `imageVisualScore` (weight `0.25`): Max cosine similarity across image pairs (if both have photos; otherwise re-normalize weights across remaining signals so text-only lost reports are not penalized unfairly!).
     - `spatioTemporalScore` (weight `0.15`): Haversine distance decay (campus zones / km radius) + temporal plausibility. **Crucial rule for all reporting orders:** If `foundTime < lostReportedTime`, do *not* auto-zero the score—owners frequently notice a loss hours or days after a finder already picked it up! Apply a soft plausibility window instead of a hard `found >= lost` cutoff.
  3. **Ambiguity Detection:** If multiple candidates score above `0.62` (or within `0.08` of the top candidate), flag `ambiguityGroupSize > 1` and surface ranked top-*K* (`K <= 5`) with human-readable bullet explanations.
- **Outputs:** Ranked `MatchCandidate[]` persisted to `matches`.

### 3.4 Verification Agent (`verification_agent.py`)
- **Role:** Proves true ownership before revealing identity/contact details or unlocking Recovery. **Never relies solely on image similarity.**
- **Inputs:** `matchId`, `lostReport`/`registeredItem` (including owner's `privateProof`), `foundReport` (including finder's `privateDetails.notes` and VLM-detected non-public features), and `claimantUserId`.
- **Two-Phase Execution:**
  - **Phase A — Challenge Generation (`/verify/generate`):**
    1. Synthesizes 2 to 4 specific, non-leading questions grounded in **asymmetric hidden facts** (facts known to the finder or pre-registered by the owner that are *not* visible in public match summaries—e.g., contents inside a bag, lockscreen image, sticker inside case, last 4 digits of serial number, exact scratch location).
    2. Never exposes the expected answer to the claimant.
    3. If neither side provided enough hidden clues (rare edge case), prompts the claimant for secondary proof (purchase receipt detail, device MAC/IMEI partial, or escalates to `NEEDS_HUMAN_REVIEW` at campus desk).
  - **Phase B — Answer Evaluation (`/verify/evaluate`):**
    1. Compares claimant answers against hidden ground truth using **deterministic checks** (exact/fuzzy serial fragment, hashed serial comparison) + **LLM semantic equivalence judging** with strict rubric (`0.0–1.0` per challenge + rationale).
    2. Enforces **hard policy guard:** `neverImageOnlyChecked = true`—requires non-visual proof score `>= 0.70` across challenges to reach `VERIFIED`; `0.45–0.69` routes to `NEEDS_HUMAN_REVIEW`; `< 0.45` marks `REJECTED` (and logs failed attempt for rate-limiting).
    3. Handles **multiple claimants / multiple candidate matches** cleanly by keeping each `(matchId, claimantUserId)` verification isolated until one passes.

### 3.5 Monitoring Agent (`monitoring_agent.py`)
- **Role:** Enables time-decoupled, reverse-order, and proactive recovery across the open case pool.
- **Triggers:**
  - Event-driven: Every new `FOUND_REPORTED` triggers immediate re-evaluation of active `LOST` watches (and eligible `REGISTERED_ITEM` profiles); every new `LOST_REPORTED` triggers re-evaluation of open `FOUND` watches.
  - Scheduled sweep (`APScheduler` every 5 minutes in `ai-service`):
    - Broadens search radius (`NORMAL` → `BROADENED_RADIUS`) for unresolved high-urgency cases after 24 hours.
    - Generates actionable suggestions (`STALE_REMINDER`) if an item has zero matches after 48 hours (e.g., *"Adding a clear photo or brand name can improve match confidence"*).
    - Flags probable duplicate reports (same user + high embedding similarity within 24 hours).

### 3.6 Recovery Agent (`recovery_agent.py`)
- **Role:** Coordinates safe, privacy-preserving return once verification passes.
- **Precondition:** Rejects execution unless `verification.verdict == "VERIFIED"`.
- **Execution:**
  1. Recommends safe, public/campus-monitored handoff zones near the found custody location (e.g., Library Security Desk, Student Center Reception) based on `custodyType` (`WITH_FINDER` vs `CAMPUS_SECURITY`).
  2. Generates a cryptographically random 6-character handoff confirmation code (e.g., `FND-4928`, stored hashed in `recovery_sessions`).
  3. Provides masked relay messaging templates and tracks state transitions (`PROPOSED` → `SCHEDULED` → `CODE_VERIFIED` → `COMPLETED`), closing the linked `Report`, `RegisteredItem` (back to `REGISTERED_SAFE` or `RECOVERED`), and `MonitoringWatch`.

---

## 4. Handling All 5 Reporting Orders End-to-End

1. **Registered before lost (`Register` → `Lost` → `Found`):** Vault item already has `ItemAIProfile` + `privateProof`. Marking lost inherits them instantly, runs Matching, and if matched later, Verification already has strong pre-loss ground truth.
2. **Lost before found (`Lost` → `Found`):** Lost report enters `AWAITING_MATCH` with an active `MonitoringWatch`. When Found arrives later, Orchestrator triggers Monitoring + Matching, emits `match:found` via Socket.IO to the waiting owner.
3. **Found before lost (`Found` → `Lost`):** Found report is indexed with `privateDetails` locked. When Lost arrives later (or if an already-registered vault item matches), Matching finds it immediately; hidden finder notes remain hidden until Verification succeeds.
4. **Never registered (`Lost` ↔ `Found`):** Intake + Vision extract full profile directly from the Lost report; Verification uses owner-supplied proof clues vs. finder hidden observations.
5. **Multiple possible matches (`1 ↔ N` or `N ↔ 1`):** Matching surfaces top-*K* ranked candidates with ambiguity indicators; owner can initiate Verification on the likeliest candidate (or dismiss wrong ones), and Verification disambiguates using non-public traits.
