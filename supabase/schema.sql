-- FINDORA – Supabase PostgreSQL Schema
-- Multi-College & Multi-Event Ready (Initial Campus: NIAT)
-- Run this script in your Supabase Project -> SQL Editor

create extension if not exists "pgcrypto";
create extension if not exists "vector";

-- Shared updated_at trigger helper
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 0. Campuses / Organizations (Enables multi-college deployment without code rewrites)
create table if not exists public.campuses (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  full_name text not null,
  domain text not null default '',
  allow_cross_event_matching boolean not null default false,
  is_active boolean not null default true,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_campuses_updated_at on public.campuses;
create trigger trg_campuses_updated_at before update on public.campuses
for each row execute function public.set_updated_at();

-- Seed initial deployment campus: NIAT – Institute of Advanced Technologies (idempotent)
insert into public.campuses (code, name, full_name, is_active, is_default)
values ('NIAT', 'NIAT', 'NIAT – Institute of Advanced Technologies', true, true)
on conflict (code) do update set full_name = excluded.full_name;

-- 1. Users
create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid references public.campuses(id) on delete set null,
  name text not null check (char_length(name) between 2 and 100),
  email text not null unique,
  password_hash text not null,
  role text not null default 'USER' check (role in ('USER', 'ADMIN')),
  status text not null default 'ACTIVE' check (status in ('ACTIVE', 'SUSPENDED')),
  campus_zone text not null default '',
  phone_masked text not null default '',
  token_version integer not null default 0,
  trust_metrics jsonb not null default '{"itemsRecovered":0,"itemsReturned":0,"falseClaimStrikes":0}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_users_role on public.users(role);
create index if not exists idx_users_campus on public.users(campus_id);

drop trigger if exists trg_users_updated_at on public.users;
create trigger trg_users_updated_at before update on public.users
for each row execute function public.set_updated_at();

-- 2. Revoked JWT Tokens (for server-side logout invalidation)
create table if not exists public.revoked_tokens (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  user_id uuid not null references public.users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_revoked_tokens_expires_at on public.revoked_tokens(expires_at);

-- 3. Events (Multiple simultaneous events per campus; zero hardcoded events)
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid references public.campuses(id) on delete set null,
  name text not null,
  code text not null unique,
  description text not null default '',
  venue text not null,
  start_time timestamptz not null,
  end_time timestamptz not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_events_active_campus on public.events(active, campus_id);

drop trigger if exists trg_events_updated_at on public.events;
create trigger trg_events_updated_at before update on public.events
for each row execute function public.set_updated_at();

-- 4. Event & Campus Safe Handoff Locations (Admin-configurable; event_id NULL = campus-wide)
create table if not exists public.event_locations (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid references public.campuses(id) on delete set null,
  name text not null,
  zone_code text not null,
  building text not null default '',
  instructions text not null default '',
  is_safe_handoff_desk boolean not null default false,
  active boolean not null default true,
  event_id uuid references public.events(id) on delete set null,
  latitude double precision default 0,
  longitude double precision default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_event_locations_zone on public.event_locations(zone_code);
create index if not exists idx_event_locations_handoff on public.event_locations(active, is_safe_handoff_desk, event_id);

drop trigger if exists trg_event_locations_updated_at on public.event_locations;
create trigger trg_event_locations_updated_at before update on public.event_locations
for each row execute function public.set_updated_at();

-- 5. Registered Belongings (Pre-Loss Vault)
create table if not exists public.belongings (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid references public.campuses(id) on delete set null,
  owner_id uuid not null references public.users(id) on delete cascade,
  title text not null,
  category text not null check (category in ('ELECTRONICS','WALLET_ID','KEYS','BAG','ACCESSORIES','DOCUMENTS','OTHER')),
  brand text not null default '',
  model text not null default '',
  primary_color text not null,
  description text not null,
  distinctive_features text not null,
  campus_location text not null,
  additional_info text not null default '',
  event_id uuid references public.events(id) on delete set null,
  event_location_id uuid references public.event_locations(id) on delete set null,
  images jsonb not null default '[]'::jsonb,
  private_serial_last4 text not null default '',
  private_serial_hash text not null default '',
  private_hidden_marks text not null default '',
  status text not null default 'REGISTERED_SAFE' check (status in ('REGISTERED_SAFE','LOST_ACTIVE','RECOVERED','ARCHIVED')),
  active_lost_report_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_belongings_owner_status on public.belongings(owner_id, status, created_at desc);
create index if not exists idx_belongings_category_status on public.belongings(category, status);

drop trigger if exists trg_belongings_updated_at on public.belongings;
create trigger trg_belongings_updated_at before update on public.belongings
for each row execute function public.set_updated_at();

-- 6. Lost Reports (event_id NULL = campus-wide report; shared investigation pipeline)
create table if not exists public.lost_reports (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid references public.campuses(id) on delete set null,
  reporter_id uuid not null references public.users(id) on delete cascade,
  belonging_id uuid references public.belongings(id) on delete set null,
  title text not null,
  category text not null check (category in ('ELECTRONICS','WALLET_ID','KEYS','BAG','ACCESSORIES','DOCUMENTS','OTHER')),
  brand text not null default '',
  primary_color text not null,
  description text not null,
  distinctive_features text not null,
  images jsonb not null default '[]'::jsonb,
  location_label text not null,
  location_zone text not null default '',
  latitude double precision default 0,
  longitude double precision default 0,
  event_id uuid references public.events(id) on delete set null,
  event_location_id uuid references public.event_locations(id) on delete set null,
  lost_at_start timestamptz not null,
  lost_at_end timestamptz,
  private_proof_note text not null default '',
  status text not null default 'OPEN' check (status in ('OPEN','MATCH_FOUND','VERIFYING','RECOVERY_IN_PROGRESS','RESOLVED','CANCELLED')),
  investigation_status text not null default 'PENDING_AI' check (investigation_status in ('PENDING_AI','MONITORING','MATCH_CANDIDATES_READY','RESOLVED','CANCELLED')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_lost_reports_reporter on public.lost_reports(reporter_id, status, created_at desc);
create index if not exists idx_lost_reports_matching on public.lost_reports(status, category, event_id, lost_at_start desc);

drop trigger if exists trg_lost_reports_updated_at on public.lost_reports;
create trigger trg_lost_reports_updated_at before update on public.lost_reports
for each row execute function public.set_updated_at();

-- 7. Found Reports (event_id NULL = campus-wide report; shared investigation pipeline)
create table if not exists public.found_reports (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid references public.campuses(id) on delete set null,
  reporter_id uuid not null references public.users(id) on delete cascade,
  title text not null,
  category text not null check (category in ('ELECTRONICS','WALLET_ID','KEYS','BAG','ACCESSORIES','DOCUMENTS','OTHER')),
  brand text not null default '',
  primary_color text not null default '',
  description text not null,
  additional_observations text not null default '',
  images jsonb not null default '[]'::jsonb,
  location_label text not null,
  location_zone text not null default '',
  latitude double precision default 0,
  longitude double precision default 0,
  event_id uuid references public.events(id) on delete set null,
  event_location_id uuid references public.event_locations(id) on delete set null,
  found_at timestamptz not null,
  custody_type text not null default 'WITH_FINDER' check (custody_type in ('WITH_FINDER','CAMPUS_SECURITY','HELP_DESK')),
  custody_location text not null default '',
  finder_private_clue text not null default '',
  available_for_future_matching boolean not null default true,
  status text not null default 'OPEN' check (status in ('OPEN','MATCH_FOUND','VERIFYING','RECOVERY_IN_PROGRESS','RESOLVED','WITHDRAWN')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_found_reports_reporter on public.found_reports(reporter_id, status, created_at desc);
create index if not exists idx_found_reports_matching on public.found_reports(status, available_for_future_matching, category, event_id, found_at desc);

drop trigger if exists trg_found_reports_updated_at on public.found_reports;
create trigger trg_found_reports_updated_at before update on public.found_reports
for each row execute function public.set_updated_at();

-- 8. Candidate Matches
create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  lost_source_type text not null check (lost_source_type in ('LOST_REPORT', 'BELONGING')),
  lost_report_id uuid references public.lost_reports(id) on delete cascade,
  belonging_id uuid references public.belongings(id) on delete cascade,
  found_report_id uuid not null references public.found_reports(id) on delete cascade,
  lost_user_id uuid not null references public.users(id) on delete cascade,
  found_user_id uuid not null references public.users(id) on delete cascade,
  scores jsonb not null default '{}'::jsonb,
  explanation jsonb not null default '[]'::jsonb,
  ambiguity_group_size integer not null default 1,
  status text not null default 'PENDING_REVIEW' check (status in ('PENDING_REVIEW','CLAIM_INITIATED','VERIFIED','REJECTED','DISMISSED','EXPIRED')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_matches_lost_user on public.matches(lost_user_id, status, created_at desc);
create index if not exists idx_matches_found_user on public.matches(found_user_id, status, created_at desc);
create unique index if not exists idx_matches_unique_lost_found
  on public.matches(lost_report_id, found_report_id)
  where lost_report_id is not null;
create unique index if not exists idx_matches_unique_belonging_found
  on public.matches(belonging_id, found_report_id)
  where belonging_id is not null;

drop trigger if exists trg_matches_updated_at on public.matches;
create trigger trg_matches_updated_at before update on public.matches
for each row execute function public.set_updated_at();

-- 9. Verifications (Non-Visual Ownership Proof Gate)
create table if not exists public.verifications (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  claimant_user_id uuid not null references public.users(id) on delete cascade,
  attempt_number integer not null default 1 check (attempt_number between 1 and 3),
  challenges jsonb not null default '[]'::jsonb,
  secondary_proof_note text not null default '',
  overall_verification_score double precision,
  verdict text not null default 'PENDING_ANSWERS' check (verdict in ('PENDING_ANSWERS','PENDING_AI_EVALUATION','VERIFIED','NEEDS_HUMAN_REVIEW','REJECTED')),
  never_image_only_checked boolean not null default true,
  reviewed_by text not null default 'UNREVIEWED' check (reviewed_by in ('UNREVIEWED','AI_AGENT','ADMIN')),
  dispute_reason text not null default '',
  admin_notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_verifications_match_claimant on public.verifications(match_id, claimant_user_id);
create index if not exists idx_verifications_verdict on public.verifications(verdict, created_at desc);

drop trigger if exists trg_verifications_updated_at on public.verifications;
create trigger trg_verifications_updated_at before update on public.verifications
for each row execute function public.set_updated_at();

-- 10. Notifications
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  type text not null check (type in ('MATCH_FOUND','VERIFICATION_REQUIRED','VERIFICATION_RESULT','RECOVERY_UPDATE','SYSTEM')),
  title text not null,
  message text not null,
  read boolean not null default false,
  link_to text not null default '',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_notifications_user_read on public.notifications(user_id, read, created_at desc);

drop trigger if exists trg_notifications_updated_at on public.notifications;
create trigger trg_notifications_updated_at before update on public.notifications
for each row execute function public.set_updated_at();

-- 11. Recoveries
create table if not exists public.recoveries (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null unique references public.matches(id) on delete cascade,
  verification_id uuid not null references public.verifications(id) on delete cascade,
  owner_id uuid not null references public.users(id) on delete cascade,
  finder_id uuid not null references public.users(id) on delete cascade,
  handoff_method text not null default 'CAMPUS_SECURITY_DESK' check (handoff_method in ('CAMPUS_SECURITY_DESK','PUBLIC_MEETUP','HELPDESK_PICKUP')),
  suggested_locations jsonb not null default '[]'::jsonb,
  scheduled_window jsonb,
  handoff_token_hash text not null default '',
  handoff_code_display text not null default '',
  status text not null default 'PROPOSED' check (status in ('PROPOSED','SCHEDULED','CODE_VERIFIED','COMPLETED','CANCELLED','DISPUTED')),
  messages jsonb not null default '[]'::jsonb,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_recoveries_owner on public.recoveries(owner_id);
create index if not exists idx_recoveries_finder on public.recoveries(finder_id);

drop trigger if exists trg_recoveries_updated_at on public.recoveries;
create trigger trg_recoveries_updated_at before update on public.recoveries
for each row execute function public.set_updated_at();

-- 12. Agent Executions (Step 4 AI Orchestrator Telemetry)
create table if not exists public.agent_executions (
  id uuid primary key default gen_random_uuid(),
  investigation_ref_id text not null,
  entity_type text not null check (entity_type in ('BELONGING','LOST_REPORT','FOUND_REPORT','MATCH','VERIFICATION','RECOVERY')),
  entity_id uuid not null,
  agent_name text not null check (agent_name in ('INTAKE','VISION','MATCHING','VERIFICATION','MONITORING','RECOVERY','ORCHESTRATOR')),
  trigger_event text not null,
  status text not null default 'QUEUED' check (status in ('QUEUED','STARTED','SUCCEEDED','DEGRADED','FAILED')),
  model_used text not null default '',
  latency_ms integer not null default 0,
  input_summary jsonb not null default '{}'::jsonb,
  output_summary jsonb not null default '{}'::jsonb,
  error text,
  created_at timestamptz not null default now()
);
create index if not exists idx_agent_executions_entity on public.agent_executions(entity_id, created_at desc);

-- 13. Audit Logs
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.users(id) on delete set null,
  actor_role text not null default 'ANONYMOUS',
  action text not null,
  resource_type text not null,
  resource_id text not null default '',
  outcome text not null default 'SUCCESS' check (outcome in ('SUCCESS','DENIED','ERROR')),
  ip_address text not null default '',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_audit_logs_created on public.audit_logs(created_at desc);

-- 14. Duplicate Report Groups
create table if not exists public.duplicate_report_groups (
  id uuid primary key default gen_random_uuid(),
  report_type text not null check (report_type in ('LOST','FOUND')),
  canonical_report_id uuid not null,
  duplicate_report_ids jsonb not null default '[]'::jsonb,
  similarity_score double precision not null default 0,
  status text not null default 'SUSPECTED' check (status in ('SUSPECTED','CONFIRMED_DUPLICATE','DISMISSED')),
  reviewed_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 15. Item AI Profiles (Prepared for Step 4 Python AI Service + pgvector)
create table if not exists public.item_ai_profiles (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid references public.campuses(id) on delete set null,
  source_type text not null check (source_type in ('BELONGING','LOST_REPORT','FOUND_REPORT')),
  source_id uuid not null,
  extracted_attributes jsonb not null default '{}'::jsonb,
  canonical_summary text not null default '',
  identified_item_type text not null default '',
  main_color text,
  brand text,
  distinctive_visual_features jsonb not null default '[]'::jsonb,
  relevant_keywords jsonb not null default '[]'::jsonb,
  analysis_status text not null default 'COMPLETED',
  provider text not null default '',
  model_used text not null default '',
  degraded_reason text,
  text_embedding vector(768),
  image_embeddings jsonb not null default '[]'::jsonb,
  verification_seeds jsonb not null default '[]'::jsonb,
  extraction_confidence double precision not null default 0,
  degraded_mode boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source_type, source_id)
);

-- Enable Row Level Security (backend uses service_role key; anon access is denied by default)
alter table public.campuses enable row level security;
alter table public.users enable row level security;
alter table public.revoked_tokens enable row level security;
alter table public.events enable row level security;
alter table public.event_locations enable row level security;
alter table public.belongings enable row level security;
alter table public.lost_reports enable row level security;
alter table public.found_reports enable row level security;
alter table public.matches enable row level security;
alter table public.verifications enable row level security;
alter table public.notifications enable row level security;
alter table public.recoveries enable row level security;
alter table public.agent_executions enable row level security;
alter table public.audit_logs enable row level security;
alter table public.duplicate_report_groups enable row level security;
alter table public.item_ai_profiles enable row level security;
