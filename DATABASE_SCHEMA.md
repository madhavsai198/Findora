# FINDORA – Database Schema (Supabase PostgreSQL + `pgvector`)

## 1. Design Principles

1. **Public vs. Private Column Separation:** Sensitive verification clues (`private_serial_last4`, `private_serial_hash`, `private_hidden_marks`, `private_proof_note`, `finder_private_clue`, `handoff_token_hash`) are stored in dedicated PostgreSQL columns and stripped by Express DTO serializers unless the caller is the authorized owner or admin.
2. **Row Level Security (RLS):** RLS is enabled on every table in [schema.sql](file:///c:/Users/madha/OneDrive/Desktop/prompt-war-x/server/supabase/schema.sql), denying direct anonymous PostgREST access while the Express backend and Python AI service authenticate via the server-side `SUPABASE_SERVICE_ROLE_KEY`.
3. **Vector Readiness (`pgvector`):** `item_ai_profiles` includes `vector(768)` powered by `pgvector` for Step 4 semantic and visual matching.

---

## 2. PostgreSQL Tables Overview

| Table | Primary Owner | Purpose |
|---|---|---|
| `campuses` | Node.js | Multi-college tenant config (`NIAT` seeded as initial default deployment) |
| `users` | Node.js | User accounts, bcrypt hashes, roles (`USER`, `ADMIN`), `token_version`, trust metrics |
| `revoked_tokens` | Node.js | SHA-256 hashes of logged-out JWTs for immediate server-side revocation |
| `events` | Node.js | Campus/community events |
| `event_locations` | Node.js | Campus zones and staffed safe handoff desks |
| `belongings` | Node.js | Pre-loss registered belongings vault |
| `lost_reports` | Node.js | Lost item reports (standalone or linked via `belonging_id`) |
| `found_reports` | Node.js | Found item reports (`available_for_future_matching = true` while `OPEN`) |
| `matches` | Python + Node.js | Candidate `(lost_report_id/belonging_id, found_report_id)` pairs & signal scores |
| `verifications` | Python + Node.js | Non-visual ownership challenge questions, claimant answers, and verdicts |
| `notifications` | Node.js + Python | User alerts pushed via Socket.IO and persisted for inbox history |
| `recoveries` | Node.js + Python | Post-verification safe handoff, masked relay messages, SHA-256 `FND-XXXX` code |
| `agent_executions` | Python AI | Telemetry and trace records for the 6 AI agents & orchestrator |
| `audit_logs` | Node.js | Security audit trail (`ACCESS_DENIED`, auth events, admin resolutions, CRUD) |
| `duplicate_report_groups` | Python AI + Admin | Suspected duplicate lost/found reports |
| `item_ai_profiles` | Python AI | Normalized attributes, canonical summaries, and `pgvector` embeddings (Step 4) |

Full executable DDL is maintained in [server/supabase/schema.sql](file:///c:/Users/madha/OneDrive/Desktop/prompt-war-x/server/supabase/schema.sql).
