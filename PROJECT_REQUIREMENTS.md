# FINDORA – Project Requirements

## 1. Executive Summary

**FINDORA (AI-Powered Lost & Found Detective)** is a hybrid, multi-agent AI Lost & Found platform designed to unify pre-loss item registration, lost-item reporting, and found-item intake into a single continuous investigation pipeline. Rather than functioning as a static bulletin board where users manually scroll through listings, FINDORA runs an asynchronous, event-driven AI investigation engine that extracts structured clues, performs multi-signal matching, enforces multi-factor ownership verification, continuously monitors open cases, and coordinates safe physical recovery.

The architecture is scoped for a **college hackathon project** that can be built and demoed incrementally—starting from a solid end-to-end vertical slice and expanding into full real-time multi-agent orchestration.

---

## 2. Current Workspace & Environment Baseline

Observed during pre-design inspection of `c:\Users\madha\OneDrive\Desktop\prompt-war-x`:

| Component | Observed State | Notes / Missing Setup |
|---|---|---|
| Project Directory | Empty (greenfield) | No existing source files, `package.json`, `requirements.txt`, or `.git` repo |
| Node.js / npm | `v24.15.0` / `11.12.1` installed | Ready for React/Vite frontend and Express backend |
| Python / pip | `Python 3.11.9`, `pip 26.2.1` (`python -m pip`) | `pip` is not directly on `PATH`; use `python -m venv` and `python -m pip` |
| Git | `2.54.0.windows.1` installed | Repository needs `git init` when implementation begins |
| MongoDB | Not installed locally on `PATH` | Requires MongoDB Atlas (recommended for hackathon) or local MongoDB Community Server |
| Docker | Not installed | Services should run natively as Node + Python processes |
| External Accounts / Keys | Not configured yet | Needs Cloudinary credentials, LLM/Vision API key (e.g., Gemini API), and JWT secret in `.env` |

---

## 3. Core Product Workflows

FINDORA must support **three distinct entry points** that all feed into **one shared AI investigation and matching engine**:

### 3.1 Workflow A — Pre-Loss Item Registration (`REGISTER`)
- **Who:** Any authenticated user.
- **Purpose:** Register valuable personal belongings *before* they are lost (e.g., laptop, headphones, student ID, wallet, backpack, keys).
- **Captured Data:**
  - Public/baseline metadata (title, category, brand, model, color, general description).
  - Reference photographs (stored privately until needed).
  - **Private Ownership Proof Clues** (e.g., hashed/masked serial number, hidden sticker inside case, engraved initials, purchase receipt/proof note) that are **never shown** to finders or other claimants.
- **Status Lifecycle:** `REGISTERED_SAFE` → (if lost) transitions/links to `LOST_ACTIVE` without re-entering details.

### 3.2 Workflow B — Report a Lost Item (`LOST`)
- **Who:** Authenticated owner (or registered user reporting a previously registered item, or a user reporting an unregistered item for the first time).
- **Purpose:** Initiate an active recovery investigation.
- **Captured Data:**
  - Either linked `registeredItemId` (inherits baseline profile + private clues) OR fresh item description + optional reference photos.
  - Last-seen location (campus zone/address + optional coordinates), time window (`lostAtStart`, `lostAtEnd`), and urgency/reward-free context.
  - Private proof details the owner remembers (used later by the Verification Agent).
- **Behavior:** Immediately triggers the Central AI Orchestrator to analyze clues, search existing `FOUND` reports, and register a persistent `Monitoring` watch if no confirmed match exists yet.

### 3.3 Workflow C — Report a Found Item (`FOUND`)
- **Who:** Any user/finder (authenticated account, or lightweight verified campus/guest finder flow with contact/session token so barriers to submitting found items stay low).
- **Purpose:** Log a discovered item with photos and discovery context.
- **Captured Data:**
  - Photographs (required or strongly encouraged; analyzed by Vision Agent).
  - Finder description, found location, found timestamp, and current custody status (e.g., `WITH_FINDER`, `CAMPUS_SECURITY`, `FRONT_DESK`).
  - **Finder-Only Private Observations** (e.g., specific contents inside a wallet/bag, lock screen wallpaper, exact serial number visible on the device) kept hidden from public search so only the true owner can verify them.

---

## 4. Required Reporting Order Matrix

The unified investigation engine must handle **every chronological order** seamlessly:

| Scenario | Sequence of Events | System Behavior |
|---|---|---|
| **1. Registered Before Lost** | `Register` → `Lost` → `Found` (or `Register` → `Found` → `Lost`) | Marking a registered item as lost promotes its stored profile & private proofs directly into the active investigation, improving match precision and instant verification readiness. |
| **2. Lost Before Found** | `Lost` → `Found` | Lost report is indexed immediately, checked against existing found items, and placed on active watch (`MONITORING`). When the found report arrives later, the Monitoring Agent re-triggers matching and alerts the owner in real time. |
| **3. Found Before Lost** | `Found` → `Lost` | Found item is indexed immediately with hidden finder clues protected. When the owner later submits a lost report (or if a pre-registered item already matches), the engine surfaces the candidate match without leaking hidden finder attributes. |
| **4. Never Registered** | `Lost` ↔ `Found` (no `Register`) | Lost reports work standalone with no dependency on prior registration; Intake + Vision extract structured attributes and prompt the owner for non-public proof clues. |
| **5. Multiple Possible Matches** | 1 `Lost` ↔ *N* `Found` (or *N* `Lost` ↔ 1 `Found`) | Matching Agent ranks top-*K* candidates with per-signal confidence breakdown. **No auto-award occurs.** Verification Agent runs independent private-detail challenges to disambiguate candidates and claimants. |

---

## 5. Functional Requirements

1. **Unified Investigation State:** Every lost/found case has a persistent investigation record tracking agent execution history, candidate matches, verification status, and recovery milestones.
2. **Real-Time Updates (Socket.IO):** Users receive live progress events as agents execute (`INTAKE_DONE`, `VISION_DONE`, `MATCH_FOUND`, `VERIFICATION_REQUIRED`, `HANDOFF_READY`).
3. **Non-Visual Verification Gate:** Ownership verification **must never** rely solely on image similarity. High visual similarity can trigger a candidate match, never direct ownership approval or contact reveal.
4. **Privacy-By-Default Exposure:** Public views or match notifications never reveal exact sensitive details (full serial numbers, ID photos, exact finder private notes, or unverified personal contact info).
5. **Explainable Matching:** Users and reviewers see *why* two items matched (e.g., category + color + brand + OCR/text clue + spatio-temporal proximity), not an opaque percentage.
6. **Incremental Hackathon Delivery:**
   - **Phase 1 (MVP Core):** Auth, Register/Lost/Found forms, Cloudinary image upload, Intake + Vision + basic Matching, MongoDB persistence.
   - **Phase 2 (Verification & Real-Time):** Central Orchestrator, Socket.IO live investigation feed, Verification Agent challenge-response flow, Monitoring Agent re-matching on new reports.
   - **Phase 3 (Recovery & Polish):** Recovery Agent masked handoff + QR/PIN confirmation, duplicate/staleness sweeps, admin/campus-desk moderation view, visual analytics dashboard.

---

## 6. Non-Functional Requirements

- **Performance:** Initial API acknowledgment `< 500 ms` (heavy AI pipeline runs asynchronously via Orchestrator and streams results over Socket.IO); typical end-to-end AI intake + matching `< 8–15 s`.
- **Reliability:** Graceful degradation if an external LLM/VLM rate-limits (structured fallback + retry queue, while explicitly marking degraded analysis rather than faking results).
- **Security:** JWT authentication, bcrypt password hashing, strict RBAC/ownership checks on private clues, signed/validated uploads, PII scrubbing/blur warnings on IDs/cards.
- **Maintainability:** Clear three-tier separation (`client/`, `server/`, `ai-service/`) with typed schemas (Zod on Node, Pydantic on Python).
