# FINDORA — AI-Verified Campus Lost & Found Platform

Built as a **single unified Next.js 15 App Router full-stack application** combining React 19 UI pages, serverless REST Route Handlers (`/api/v1/*`), server-side **Google Gemini** (`@google/genai`) + deterministic fallback AI analysis & matching, **Supabase PostgreSQL**, and **Cloudinary** media storage—ready for **one-click Vercel deployment**.

Configured out of the box for **NIAT – Institute of Advanced Technologies** (`NIAT`), while cleanly multi-campus and multi-event reusable through Supabase (`campuses`, `events`, `event_locations`) and environment variables.

## Architecture Overview

- **Frontend & UI (`src/app/`, `src/components/`, `src/context/`)**: Next.js 15 App Router + React 19 + Tailwind CSS v4 (`@tailwindcss/postcss`), SEO metadata (`robots.ts`, `sitemap.ts`, JSON-LD), RBAC guards (`ProtectedRoute`, `AdminRoute`), and dynamic active-event + safe-handoff-desk configuration.
- **API Route Handlers (`src/app/api/v1/`)**: Full serverless REST backend implementing JWT + `bcryptjs` authentication, `revoked_tokens` logout invalidation, `SUSPENDED` account enforcement, privacy redaction (`finderPrivateClue`, `privateProofNote`, `VERIFIED_ONLY` media), ownership challenge verification (`never_image_only_checked`), safe handoff code scheduling, notifications, and admin governance + audit logging.
- **Native TypeScript AI Engine (`src/lib/server/ai/`)**: Server-side multimodal Gemini (`gemini-3.5-flash-lite`) intake & 4-axis candidate match scoring with deterministic TF-IDF / Haversine / color-brand-clue local fallback (`degradedMode: true`) when offline or throttled.
- **Database & Seed (`supabase/schema.sql`, `scripts/seed-admin.mjs`)**: Supabase PostgreSQL schema with NIAT defaults and idempotent admin seeding.

## Local Development

```bash
npm install
cp .env.example .env.local   # Populate Supabase, Gemini, Cloudinary, and secrets
npm run seed:admin           # Optional: create/update default NIAT admin user
npm run dev                  # http://localhost:3000
```

## Verification & Testing

```bash
npx tsc --noEmit
npm test
npm run build
```

## Single-Project Vercel Deployment

1. Import `https://github.com/madhavsai198/Findora.git` into **Vercel** as a **Next.js** project (Root Directory: `./`).
2. Add your environment variables in **Vercel Project Settings -> Environment Variables** (matching `.env.example`):
   - `CAMPUS_CODE`, `CAMPUS_NAME`, `CAMPUS_FULL_NAME`
   - `NEXT_PUBLIC_CAMPUS_NAME`, `NEXT_PUBLIC_CAMPUS_FULL_NAME`, `NEXT_PUBLIC_SITE_URL`
   - `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
   - `JWT_SECRET`, `JWT_EXPIRES_IN`, `INTERNAL_API_SECRET`
   - `GEMINI_API_KEY`, `GEMINI_MODEL`
   - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `ALLOW_LOCAL_UPLOAD_FALLBACK=false`
3. Deploy — both UI routes (`/`) and serverless backend/AI endpoints (`/api/v1/*`) deploy together on your Vercel domain with zero cross-origin setup or separate Render backend required.
