# Project Guide

This project uses a structured workflow to go from a product idea to a fully built app. Treat the stages below as internal milestones, not approval gates. When one prompt requests work spanning multiple stages, complete all requested stages in order and deliver the end result in the same run.

---

## Core Rule: Complete the Requested Workflow

Do not stop for approval between stages or features. Continue through every stage needed to fulfill the prompt, using outputs from earlier stages as inputs to later ones. Ask a single, consolidated clarifying question only when a missing decision genuinely blocks implementation; otherwise use sensible defaults and state them in the final summary. Do not perform external or irreversible actions, such as deploying to production, unless the user explicitly requested them.

---

## The Build Workflow

### Stage 1 — Engineering Plan
**Skill:** `/engineering-planner`
**Input:** A PRD or product description from the user
**Output:** `docs/engineering/hld.md` + `docs/engineering/lld.md`

Transform the user's requirements into two documents:
- `hld.md` — high-level design. Must include a dedicated **System Architecture** section (architecture diagram in Mermaid showing frontend, backend, database, AI/LLM, third-party services, and hosting; component responsibilities; request/data flow between layers; deployment architecture), plus stack, flows, database design, API spec, and folder structure
- `lld.md` — low-level design with one detailed spec block per feature (user flow, DB schema, DB tasks, API routes, state management, component spec, design, and edge cases)

Before generating, resolve only architectural decisions that genuinely block progress. If a reasonable default is available, use it and document the choice rather than pausing for approval.

Continue to Stage 2 when it is part of the user's request.

---

### Stage 2 — Implementation Specs
**Skill:** `/implementation-specs`
**Input:** `docs/engineering/hld.md` and `docs/engineering/lld.md` (from Stage 1)
**Output:** `docs/specs/` — detailed spec files + `docs/specs/supabase-schema.sql` + `.env.example`

Read the HLD and LLD and generate granular, runnable implementation specs. The LLM decides what spec files are needed based on these documents. Always includes:
- `docs/specs/supabase-schema.sql` — paste-and-run SQL for Supabase SQL Editor (tables, RLS policies, indexes, triggers)
- `.env.example` — every environment variable the app needs, grouped by service

Continue to Stage 3 when it is part of the user's request.

---

### Stage 3 — Frontend Setup
**Skill:** `/frontend-setup`
**Input:** Specs from Stage 2
**Output:** Scaffolded Next.js 14 (App Router) project with full folder structure

Scaffold the Next.js project based on the folder structure and conventions defined in the specs. Use the project folder given in the prompt or the current workspace; ask only if the destination is ambiguous in a way that could overwrite existing work.

Continue to Stage 4 when it is part of the user's request.

---

### Stage 4 — Feature Implementation
**Input:** Spec files from `docs/specs/`
**Process:** Build one feature at a time

For each requested feature, read its relevant spec file(s) from `docs/specs/` and implement it. Work through all requested features in the same run; do not ask for confirmation between features.

> **Always apply `/design-system` when writing any frontend code.** All colors, spacing, typography, and component styles must come from the design system defined in `docs/design.md`.

Continue to Stage 5 when it is part of the user's request.

---

### Stage 5 — Testing
**Input:** Implemented features from Stage 4
**Output:** Test suite covering unit, integration, and E2E flows

For each implemented feature:
1. Write unit tests for business logic and utility functions
2. Write integration tests for API routes and database interactions
3. Write E2E tests for critical user flows (auth, core feature paths)
4. Run the full test suite and fix any failures before proceeding

Run the relevant tests and fix failures before reporting the result. Continue to Stage 6 only if deployment is part of the user's request.

---

### Stage 6 — Deploy
**Input:** Tested, passing codebase from Stage 5
**Output:** Live production deployment

Steps:
1. Check that the required environment variables are configured; report missing values without exposing secrets.
2. Run the production build locally to catch build errors.
3. Deploy to the target platform (Vercel, Supabase, etc.) only when the user explicitly requested deployment.
4. Smoke test the live deployment against critical flows.

Continue to Stage 7 when it is part of the user's request and its prerequisites are available.

---

### Stage 7 — Security Fixes
**Skill:** `/security-foundation`
**Input:** Live deployed app + all engineering docs and specs
**Output:** `docs/security/security-plan.md` + `supabase/rls-policies.sql` + `src/lib/security/`

Review all engineering and spec documents, audit the deployed app, identify every security surface, and implement all required security controls. Covers auth, protected routes, API validation, rate limiting, prompt injection protection, token limits, chat security, file upload security, environment variable protection, and audit logging.

Complete the requested security work in the same run and summarize the resulting controls and files.

---

## Skills Reference

| Skill | Command | What it does |
|---|---|---|
| Engineering Planner | `/engineering-planner` | PRD → `docs/engineering/hld.md` + `docs/engineering/lld.md` |
| Implementation Specs | `/implementation-specs` | Engineering docs → granular spec files + `supabase-schema.sql` + `.env.example` |
| Frontend Setup | `/frontend-setup` | Scaffolds a Next.js 14 App Router project |
| Design System | `/design-system` | Enforces brand colors, typography, spacing, and component styles on all UI code |
| Security Foundation | `/security-foundation` | Implements all security controls → `docs/security/security-plan.md` + `supabase/rls-policies.sql` + `src/lib/security/` |

---

## Docs Reference

| File | Created by | Purpose |
|---|---|---|
| `docs/engineering/hld.md` | `/engineering-planner` | High-level design: architecture, flows, DB design, API spec |
| `docs/engineering/lld.md` | `/engineering-planner` | Low-level design: per-feature flows, DB, API, components, and edge cases |
| `docs/specs/*.md` | `/implementation-specs` | Additional granular specs derived from the engineering docs |
| `docs/specs/supabase-schema.sql` | `/implementation-specs` | Run this in Supabase SQL Editor to create all tables |
| `.env.example` | `/implementation-specs` | All environment variables — copy to `.env.local` and fill in values |
| `docs/security/security-plan.md` | `/security-foundation` | Security controls, audit log, RLS policies |

---

## Key Constraints

- **Preserve stage order and dependencies** when the requested work spans multiple stages; stages are not approval gates.
- **Do not request approval after each stage or feature.** Complete the requested workflow and provide one concise end-of-run summary.
- **Use sensible, documented defaults** for non-blocking missing decisions; ask only when the answer is necessary to proceed safely or correctly.
- **Never write feature code before the required specs exist.** Generate missing prerequisite specs as part of the same requested workflow, then continue.
- **Do not deploy or perform other external, irreversible actions unless explicitly requested.**