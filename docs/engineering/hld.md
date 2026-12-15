# ContractIQ — High-Level Design (HLD)

**Source:** `docs/ContractIQ_PRD.md` v1.0 (June 24, 2026)
**Status:** Draft · **Companion:** `docs/engineering/lld.md` (per-feature low-level design)
**Design tokens:** `docs/design.md` (allNeurons Design System)

---

## 1. Executive Summary

| Item | Detail |
|---|---|
| **Project** | ContractIQ |
| **Business goal** | Cut NDA/MSA review time from ~90 minutes to ≤ 15 minutes for SMBs and freelancers without in-house counsel |
| **Problem** | Non-lawyers sign NDAs/MSAs without understanding auto-renewal, liability caps, IP assignment, etc. Lawyer review costs $1,500–$3,000/contract; enterprise CLM tools are priced and built for legal teams; generic chat tools give no page attribution, schema, or confidence |
| **Solution** | Upload a text-layer PDF → server extracts text once → GPT-4o extracts 10–12 standard terms (+ up to 5 custom) with value, page, confidence and verbatim source sentence → user verifies in a side-by-side viewer, edits values, and chats with the contract (answers grounded only in the document, with page citations) |
| **Target users** | Primary: founders / ops / procurement leads at 5–250 person companies. Secondary: freelancers signing client MSAs |
| **North Star** | Median time from upload to completed key-term review ≤ 15 min (baseline 90 min) |
| **Success criteria** | Extraction F1 ≥ 88% (NDA) / 85% (MSA); page attribution ≥ 92%; confidence calibration error ≤ 0.10; time-to-first-term ≤ 30 s P95 (≤ 20 pages); chat ≤ 15 s P95; correction rate ≤ 12%; chat hallucination ≤ 5%; cost ≤ $0.25 per 20-page analysis; 30-day retention ≥ 45%; NPS ≥ 40 |

---

## 2. Product Scope

### In scope (MVP: PRD releases v0.1–v1.0, weeks 1–14)
- Email/password auth (Supabase Auth), email verification, session persistence.
- PDF upload (≤ 10 MB, ≤ 20 pages, ≤ 15,000 tokens, text-layer only, English), contract type selection (NDA / MSA).
- One-time server-side text extraction with `[PAGE N]` markers, stored in `contracts.contract_text`.
- Pre-processing preview of standard terms per contract type; up to **5** custom terms.
- GPT-4o key-term extraction: `term_name, value, page_number, confidence_score, source_sentence`.
- Results page: two panels — PDF.js viewer (or text-viewer fallback) + key-terms panel; colour-coded confidence; ⚠️ for < 50%; expandable "Why?" source sentence; click-to-navigate to page.
- Inline editing with "Edited" badge; original AI value preserved.
- Contract chat grounded in the document, mandatory `[Page X]` citation, persistent history.
- Dashboard: totals, NDA/MSA split, sortable history, status.
- Feedback (thumbs + comment), delete-contract (cascade), disclaimers, rate limiting, error/retry states, WCAG 2.1 AA, security audit, onboarding tooltips.

### Out of scope (MVP)
Scanned/OCR PDFs · non-English or non-US/UK-law contracts · contract types other than NDA/MSA · contracts > 20 pages · multi-user workspaces · billing/payments · public API · fine-tuning · native apps.

### Future enhancements
| Release | Items |
|---|---|
| v1.1 (wks 15–18) | CSV export, PDF summary export, batch upload (≤ 5), dashboard analytics charts |
| v1.2 (wks 19–24) | OCR (AWS Textract or equiv.), side-by-side contract comparison, email notifications, team workspaces, non-US few-shot examples |
| Later | Plan quotas + Stripe billing (PRD §12), chunked RAG for long contracts, fine-tuned extraction model, public trust page |

> **Phase mapping used in this doc:** Phase 1 = v0.1–v1.0, Phase 2 = v1.1, Phase 3 = v1.2 + billing.

---

## 3. System Architecture

### 3.1 Architecture diagram

```mermaid
flowchart LR
  subgraph Client["Browser (desktop-first, responsive)"]
    UI["Next.js 14 App Router UI<br/>React + Tailwind"]
    PDFJS["PDF.js viewer<br/>(signed URL)"]
    TXT["Text viewer fallback<br/>([PAGE N] parser)"]
  end

  subgraph Netlify["Netlify (Next.js runtime)"]
    RSC["Server Components / Middleware<br/>session guard"]
    API["Route Handlers /api/* (Node runtime)<br/>validation · orchestration · rate limit"]
    PARSE["pdf-parse<br/>text + page markers"]
  end

  subgraph Supabase["Supabase (single project)"]
    AUTH["Auth (email/password)"]
    DB[("Postgres + RLS<br/>contracts, key_terms, chat, feedback")]
    STORE[("Storage bucket 'contracts'<br/>signed URLs, 1h")]
    CRON["pg_cron retention job"]
  end

  OAI["OpenAI API<br/>GPT-4o (JSON mode)"]
  MON["Uptime Robot → Slack<br/>Netlify logs · OpenAI usage"]

  UI -->|auth, reads under RLS| AUTH
  UI -->|reads under RLS| DB
  UI -->|fetch /api/*| API
  UI --> PDFJS
  UI --> TXT
  PDFJS -->|signed URL| STORE
  RSC --> AUTH
  API --> PARSE
  API -->|service-role writes + user-scoped reads| DB
  API -->|non-blocking upload| STORE
  API -->|server only: extraction, chat| OAI
  CRON --> DB
  CRON --> STORE
  MON -.-> Netlify
  MON -.-> Supabase
  MON -.-> OAI
```

### 3.2 Component responsibilities

| Component | Responsibility | Does NOT do |
|---|---|---|
| **Next.js UI (client + RSC)** | Auth screens, dashboard, upload wizard, results page, chat, feedback; direct Supabase reads for lists (RLS-protected) | Never calls OpenAI; never holds secrets |
| **Route Handlers (`/api/*`)** | Authenticate request via Supabase session cookie, validate (zod), rate-limit, run PDF parsing, call OpenAI with retries, persist results, issue signed URLs, export files | No business rules beyond orchestration (PRD: "thin") |
| **pdf-parse** | Extract text per page at upload; detect scanned PDFs (< 100 words); count pages | OCR |
| **Supabase Auth** | Sign-up/in/out, email verification, JWT sessions | — |
| **Supabase Postgres** | System of record, RLS on every table, `term_corrections` view, rate-limit counters | — |
| **Supabase Storage** | Original PDF for the viewer only (non-blocking) | AI pipeline never reads it |
| **OpenAI GPT-4o** | Extraction (JSON mode, temp 0.1), chat (temp 0.4) | Not called from client; no training on data (`user` param, no opt-in) |
| **PDF.js** | Render PDF pages lazily, zoom, page navigation | — |

### 3.3 Request / data flow between layers

1. **Upload (sync, ≈ 2–6 s):** client → `POST /api/contracts/upload` (multipart) → validate → pdf-parse → insert `contracts` row (`status='uploaded'`, `contract_text`, `page_count`, `token_estimate`) → best-effort Storage upload (sets `file_path` on success) → returns `contract_id` + page count.
2. **Preview + custom terms (client-only until submit):** client renders standard term list for the chosen type; custom terms held in local state.
3. **Process (sync request, ≤ 30 s budget):** client → `POST /api/contracts/:id/process` with custom terms → insert `custom_key_terms`, set `status='processing'` → build prompt from stored `contract_text` → GPT-4o (3 attempts, backoff; 1 JSON-repair retry) → validate/normalise → insert `key_terms` → `status='completed'`. On failure `status='error'` with `error_message`, retryable without re-upload.
4. **Results:** RSC loads contract + terms (RLS); viewer requests `GET /api/contracts/:id/pdf-url` for a 1-hour signed URL; falls back to text viewer if `file_path` is null or URL fetch fails.
5. **Edit:** `PATCH /api/key-terms/:id` updates `edited_value`, `is_edited`, preserves `original_value`.
6. **Chat:** `POST /api/chat` → load contract text + full history (≤ 200) → classify (`contract|history|both`) → GPT-4o → ensure `[Page X]`/"cannot find" shape → persist both messages → return.

### 3.4 Deployment architecture

| Layer | Platform | Notes |
|---|---|---|
| Frontend + API | **Netlify** (Next.js 14 via `@netlify/plugin-nextjs`; Route Handlers as Node serverless functions) | Process route needs ≥ 26 s function timeout → Netlify Pro (60 s limit configured via `netlify.toml`) |
| Database/Auth/Storage | **Supabase Pro** (before beta; free tier for dev) | Single project; schema applied from `docs/specs/supabase-schema.sql` (Stage 2) |
| Scheduled jobs | Supabase `pg_cron` | Daily retention purge |
| Secrets | Netlify env vars | `OPENAI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY` server-only |
| Environments | `local` (Supabase CLI/free project), `preview` (Netlify deploy previews → staging Supabase), `production` | |
| Observability | Netlify logs, Supabase dashboard, OpenAI usage dashboard, Uptime Robot (`/api/health`) → Slack | Cost alert at 80% of budget |

### 3.5 Key architectural decisions

| # | Decision | Rationale | Trade-off / deviation from PRD |
|---|---|---|---|
| AD-1 | **Next.js 14 App Router** frontend (fixed by engineering-planner skill) | Skill mandates it; RSC gives auth-gated server rendering | PRD says "React SPA"; this is a deliberate deviation, compatible with PDF.js and Tailwind |
| AD-2 | **Backend = Next.js Route Handlers (Node runtime)**, not Supabase Edge Functions | `pdf-parse` needs Node APIs; one deployable; PRD allows "Edge Functions or hosted Node API" | Cold starts (~300 ms+) accepted within 30 s budget |
| AD-3 | **Extract text once at upload; store in `contracts.contract_text`** | PRD FR-03: pipeline and chat never depend on Storage | Text in DB (encrypted at rest) — documented in privacy section |
| AD-4 | **Storage is non-blocking** | PRD §5: failure only hides the PDF viewer | Needs text-viewer fallback (FR-06) |
| AD-5 | **Full-document context, no vector retrieval** | Contracts ≤ 15k tokens; avoids retrieval misses | Revisit chunked RAG if limits rise |
| AD-6 | **Self-reported confidence in the same call** | No second inference; lower cost/latency | Calibration monitored monthly (see §9.7) |
| AD-7 | **RLS everywhere; service role only in server code** | PRD FR-13; defence in depth (route checks ownership too) | Service-role key must never reach the client |
| AD-8 | **Synchronous processing** (request waits for OpenAI) with 3-step progress UI driven by client timers + status polling | Simplest design that meets ≤ 30 s; avoids a queue | If P95 slips, move to background job + Realtime status |
| AD-9 | **Postgres-based rate limiting** (`rate_limits` table, fixed window) | No Redis; adequate for beta (100 concurrent) | Replace with Upstash/Redis if > 1,000 concurrent |
| AD-10 | **Confidence stored as integer 0–100** (model returns 0.0–1.0; converted server-side) | One unit across DB/UI/eval | Documented conversion in `lib/ai/normalize.ts` |
| AD-11 | **Chat history = full history up to 200 messages** | PRD §7 and assumption 14 (supersedes "last 10 turns" in §8) | Larger prompt; bounded by 200 cap and token guard |
| AD-12 | **Custom terms limit = 5** | PRD §5 constraint (FR-05's "at least 5" read as "support 5") | Enforced in UI, API, and DB check |

---

## 4. User Personas

| Persona | Responsibilities | Permissions | Primary workflows |
|---|---|---|---|
| **Founder / Ops Lead (primary)** | Signs 5–15 NDAs/MSAs monthly; accountable for obligations | Own contracts, terms, chats, feedback only (RLS `user_id = auth.uid()`) | Upload → review terms → verify low-confidence items → chat → decide to sign / escalate to lawyer |
| **Freelancer / Consultant (secondary)** | Reviews client MSAs with power imbalance | Same | Upload MSA → spot liability/IP/payment terms → ask "what if I terminate early?" |
| **Visitor (unauthenticated)** | — | Landing page only | Read value prop → Sign up / Sign in |
| **Internal Admin / Operator (non-UI at MVP)** | Prompt owner, eval runner, SRE | Supabase dashboard + service role (no in-app admin UI) | Review `term_corrections` view; run eval harness; monitor costs |

No in-app role system at MVP (single `user` role). Team seats arrive in v1.2.

---

## 5. User Flows

Format: **User Action → Frontend Behavior → Backend Processing → Database Interaction → System Response**.

### 5.1 Sign up (US-001, FR-01)
- Click "Get Started Free" → modal/page with email + password (min 8 chars), client zod validation → `supabase.auth.signUp` → Supabase creates `auth.users` row; trigger `handle_new_user` inserts `profiles` row → "Check your email" screen; after verification link → `/auth/callback` exchanges code → redirect `/dashboard` (empty state). Invalid input / existing email → inline error (no account enumeration in message wording).

### 5.2 Sign in / out
- Submit credentials → `signInWithPassword` → cookie session set by `@supabase/ssr` → redirect to `?next=` or `/dashboard`. Wrong credentials → "Email or password is incorrect". Unverified → "Verify your email" with resend. Sign out → `signOut`, clear cookies → `/`. Target ≤ 10 s end-to-end.

### 5.3 Dashboard (US-008, FR-10)
- Open `/dashboard` → RSC fetches `contracts` (RLS) + aggregate via `GET /api/dashboard/summary` → DB: `count(*)`, `count by contract_type`, last 5 and sortable list → UI renders summary cards, table (sort by date/name/type), primary CTA "Review a Contract". Empty state: "No contracts reviewed yet — upload your first contract to begin". Row click → `/contracts/:id`.

### 5.4 Core flow — upload → preview → process (US-002, US-005, FR-02/03/05)
1. **Choose type + drop PDF** → client checks type/size (≤ 10 MB, `application/pdf`) → `POST /api/contracts/upload` → server validates magic bytes `%PDF-`, size, pages ≤ 20, words ≥ 100, tokens ≤ 15,000 → pdf-parse → `INSERT contracts(status='uploaded')` → Storage upload attempt → `201 {contract_id, page_count, storage_ok}`. Errors: `SCANNED_PDF`, `TOO_LARGE`, `TOO_MANY_PAGES`, `TOO_LONG`, `NOT_PDF`, `CORRUPT_PDF`.
2. **Preview** → UI lists standard terms for NDA (10) or MSA (12) from `lib/ai/term-library.ts`; "+ Add Key Term" (≤ 5, ≤ 80 chars, unique, no duplicates of standard names) adds "Custom" badge.
3. **Process** → `POST /api/contracts/:id/process {custom_terms[]}` → rate-limit check → insert `custom_key_terms` → `status='processing'` → OpenAI → insert `key_terms` → `status='completed'`. UI shows 3-step progress (extracting text ✓, analysing with AI, compiling results) and navigates to `/contracts/:id`.
4. **Failure** → `status='error'`, message "We couldn't analyse this contract. Try again in a few minutes." + **Retry** button (re-calls process; no re-upload).

### 5.5 Results review (US-003, 004, 006, 009, FR-04/06/07/11)
- Open `/contracts/:id` → RSC loads contract, terms, custom terms, feedback → client fetches signed URL → PDF.js renders (lazy pages) → user clicks a term's page chip → viewer smooth-scrolls to page with highlight; low-confidence (< 50%) terms show ⚠️ + tooltip and auto-highlight target page; "Why?" expands `source_sentence` → click value to edit → `PATCH /api/key-terms/:id` → DB updates `edited_value`, `is_edited=true`, keeps `original_value`, `edited_at` → "Edited" badge. Disclaimer banner always visible.

### 5.6 Chat (US-007, US-012, FR-08/09)
- Open Chat tab → load existing session + messages (RLS) → type question → optimistic user bubble → `POST /api/chat {contract_id, message}` → rate-limit → load `contract_text` + history (≤ 200) → classify → OpenAI → ensure citation/fallback → insert user + assistant messages → response rendered left-aligned with "Source: Page X" link that scrolls the viewer. Timeout > 15 s → inline retry.

### 5.7 Feedback (US-010, FR-12)
- Thumbs up/down + optional comment (≤ 1,000 chars) → `POST /api/feedback` → upsert on `(user_id, contract_id)` → "Thanks" toast.

### 5.8 Export (US-011, Phase 2)
- Click Export → `GET /api/contracts/:id/export?format=csv|pdf` → server builds file from `key_terms` (effective value = edited ?? original) → `Content-Disposition: attachment` → browser download ≤ 5 s.

### 5.9 Delete contract (privacy, GDPR)
- Dashboard/results "Delete" → confirm dialog → `DELETE /api/contracts/:id` → remove Storage object, delete `contracts` row (cascades `key_terms`, `custom_key_terms`, `chat_sessions`, `chat_messages`, `user_feedback`) → 204 → list refresh.

### 5.10 Admin / operations (no UI)
- Operator runs offline eval (`scripts/eval`) against labelled set → reads F1/calibration → updates prompt version in `lib/ai/prompts/` → deploy. Correction-rate alert (> 12%/7 days) from `term_corrections` view triggers prompt review.

---

## 6. Frontend Architecture

### 6.1 Stack
| Concern | Choice |
|---|---|
| Framework | Next.js 14 App Router, TypeScript (strict) |
| Styling | Tailwind CSS mapped to design-system tokens (`docs/design.md`): Inter Display, 4 px spacing grid, semantic colours, flat depth |
| UI primitives | Radix UI (Dialog, Tooltip, Tabs, Toast) wrapped as `components/ui/*` for a11y |
| Server state | TanStack Query (contracts, key terms, chat) |
| Local/UI state | `zustand` slice for upload wizard + viewer `targetPage` |
| Forms/validation | `react-hook-form` + `zod` (schemas shared with API) |
| Supabase | `@supabase/ssr` (cookie sessions), browser + server clients |
| PDF | `pdfjs-dist` (worker loaded from `/public`), virtualised page list |
| Icons | `lucide-react` |

### 6.2 Routing

| Route | Type | Auth | Purpose |
|---|---|---|---|
| `/` | Static (RSC) | public | Landing: value prop, demo GIF, "Sign In" / "Get Started Free" |
| `/sign-in`, `/sign-up` | Client forms | public (redirect if authed) | Auth |
| `/auth/callback` | Route handler | public | Email verification code exchange |
| `/dashboard` | RSC + client table | required | Summary + history |
| `/contracts/new` | Client wizard | required | Type → upload → preview → process |
| `/contracts/[id]` | RSC + client | required (owner) | Results: viewer, key terms, chat tab, feedback |
| `/privacy`, `/terms` | Static | public | Legal pages (launch dependency) |

`middleware.ts` refreshes the Supabase session and redirects unauthenticated requests for protected paths to `/sign-in?next=…`.

### 6.3 Page / component hierarchy

```
app/layout.tsx (Providers: QueryClient, Toaster; footer "Powered by OpenAI GPT-4o")
├─ (marketing)/page.tsx → Hero, ValueProps, DemoGif, CTAButtons
├─ (auth)/sign-in, sign-up → AuthForm
└─ (app)/layout.tsx → AppShell (TopNav, UserMenu)
   ├─ dashboard/page.tsx → SummaryCards, TypeBreakdown, ContractTable(Sortable), EmptyState
   ├─ contracts/new/page.tsx → UploadWizard
   │    ├─ ContractTypeSelect → DropZone → ExtractionStatus
   │    ├─ TermPreviewCard → CustomTermInput + CustomTermChip(×≤5)
   │    └─ ProcessButton → ProgressSteps
   └─ contracts/[id]/page.tsx → ResultsLayout (two-panel)
        ├─ ContractViewer
        │    ├─ PdfViewer (PdfPage[], ZoomControls, PageNav)
        │    └─ TextViewer (fallback; parses [PAGE N])
        ├─ RightPanel (Tabs: "Key terms" | "Chat")
        │    ├─ KeyTermsPanel → KeyTermRow (ConfidenceBadge, PageChip, WhyDisclosure, InlineEditor, EditedBadge, LowConfidenceWarning)
        │    └─ ChatPanel → MessageList, MessageBubble, CitationLink, ChatInput
        ├─ DisclaimerBanner
        └─ FeedbackWidget
```

### 6.4 UX states (every data surface)

| Surface | Loading | Empty | Error |
|---|---|---|---|
| Dashboard | Skeleton cards + rows | "No contracts reviewed yet…" + CTA | Inline retry banner |
| Upload | Progress + "Extracting text…" | — | Specific message per error code (scanned, size, pages, tokens) |
| Processing | 3-step progress; keeps "~30 s" copy | — | Error panel + Retry (status `error`) |
| Key terms | Skeleton rows | "No terms found — try verifying in the document" | Retry |
| Viewer | Page skeletons (lazy) | — | Auto-switch to TextViewer + "Download PDF" link |
| Chat | Typing indicator | Suggested prompts (e.g. "Is there an auto-renewal clause?") | Failed message with retry |

**Responsive:** desktop-first two-panel (min 1024 px); < 1024 px stacks viewer above tabs; < 640 px shows a "best on desktop" notice (PRD: warn mobile users).
**Accessibility (WCAG 2.1 AA):** all colour signals paired with text/icon (confidence % + label, ⚠️ icon with `aria-label`); focus ring 2 px Blue 500; full keyboard operation (tabs, dialog trap, `Esc`); `aria-live="polite"` on processing steps and chat; contrast from design tokens (Grey 900 on white); legal jargon terms have tooltips with plain-English explanations; reduced-motion respected.

---

## 7. Backend Architecture

### 7.1 Stack
Next.js Route Handlers (`runtime = 'nodejs'`, `maxDuration` set per route) · TypeScript · `zod` · `pdf-parse` · `openai` SDK · `@supabase/supabase-js` (user-scoped client from cookie; admin client for privileged writes) · `pdfkit` or `@react-pdf/renderer` (PDF export) · `pino` logging.

### 7.2 Core systems

| System | Design |
|---|---|
| **Authentication** | `getUser()` from Supabase cookie session in `withAuth()` wrapper; 401 `UNAUTHENTICATED` otherwise |
| **Authorisation** | Every handler loads the resource via the *user-scoped* client (RLS) → 404 if not found (no existence leak); admin client used only for writes that must bypass RLS (none for user data at MVP except retention job) |
| **Validation** | zod schemas in `lib/validation/*`; reject unknown keys (`.strict()`); UUID checks on params; file magic-byte + size checks |
| **Business logic** | Thin services in `lib/services/*` (`contracts`, `extraction`, `chat`, `export`) — orchestration only |
| **Middleware** | `middleware.ts` (session refresh + route guard); `withRateLimit(bucket)` on AI routes; request-id header for tracing |
| **Rate limits (per user)** | upload 10/hour; process 20/hour; chat 30/10 min; feedback 20/hour; edits 120/hour. Postgres `rate_limits(user_id, bucket, window_start, count)` upsert-increment; 429 `RATE_LIMITED` with `Retry-After` |
| **Error handling** | Typed `AppError(code, httpStatus, userMessage)`; central `toResponse()`; JSON shape `{ error: { code, message, request_id } }`; no stack traces/PII in responses; no silent failures (PRD §5) |
| **OpenAI resilience** | 3 attempts, exponential backoff (1 s, 2 s, 4 s) on 429/5xx/timeouts; per-call timeout 20 s; one JSON-repair retry; on exhaustion `status='error'` |
| **Logging** | Structured logs: request id, user id hash, route, latency, token counts, cost estimate; **never** log contract text or prompts |
| **Idempotency** | `process` is idempotent per contract: if `status='completed'` returns existing results; if `processing` returns 409 `ALREADY_PROCESSING`; `error` or `uploaded` runs (deleting stale `key_terms` first) |
| **Retention** | `pg_cron` daily: delete Storage objects where `last_accessed_at < now() - 90 days`, set `file_path = NULL`, keep text/terms until user deletes (per PRD: PDFs auto-deleted) |

### 7.3 Service interaction diagram

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser
  participant A as /api route
  participant P as pdf-parse
  participant D as Supabase DB
  participant S as Supabase Storage
  participant O as OpenAI

  B->>A: POST /contracts/upload (PDF, type)
  A->>A: auth + rate-limit + validate
  A->>P: parse(buffer)
  P-->>A: pages[], text with [PAGE N]
  A->>D: insert contracts (status=uploaded, contract_text)
  A--)S: upload PDF (non-blocking)
  S--)A: ok / error
  A->>D: update file_path (if ok)
  A-->>B: 201 {contract_id, page_count, storage_ok}
  B->>A: POST /contracts/:id/process {custom_terms}
  A->>D: status=processing, insert custom terms
  A->>O: extraction prompt (contract_text, terms)
  O-->>A: JSON terms
  A->>D: insert key_terms, status=completed
  A-->>B: 200 {terms}
  B->>A: POST /chat {contract_id, message}
  A->>D: load text + history
  A->>O: grounded chat completion
  O-->>A: answer [Page X]
  A->>D: insert user+assistant messages
  A-->>B: 200 {message}
```

---

## 8. Database Design and Schema

Single Supabase Postgres project. All tables: `uuid` PKs (`gen_random_uuid()`), `timestamptz` audit columns, RLS enabled with owner-only policies (`user_id = auth.uid()`). The paste-and-run SQL is produced in Stage 2 (`docs/specs/supabase-schema.sql`, FR-14); the definitions below are authoritative.

```mermaid
erDiagram
  auth_users ||--|| profiles : has
  auth_users ||--o{ contracts : owns
  contracts ||--o{ key_terms : has
  contracts ||--o{ custom_key_terms : has
  contracts ||--o{ chat_sessions : has
  chat_sessions ||--o{ chat_messages : has
  contracts ||--o{ user_feedback : receives
  auth_users ||--o{ rate_limits : consumes
```

### 8.1 `profiles`
Purpose: app-level user record; extension point for plans. 
| Column | Type | Constraints |
|---|---|---|
| id | uuid | PK, FK → `auth.users(id)` ON DELETE CASCADE |
| email | text | NOT NULL |
| full_name | text | NULL |
| plan | text | NOT NULL DEFAULT `'trial'`, CHECK in (`trial`,`starter`,`growth`,`pro`) — *stub; unenforced at MVP* |
| created_at | timestamptz | DEFAULT now() |

Trigger `on_auth_user_created` → inserts profile. Index: none beyond PK.

### 8.2 `contracts`
| Column | Type | Constraints / notes |
|---|---|---|
| id | uuid | PK |
| user_id | uuid | NOT NULL, FK → `auth.users` ON DELETE CASCADE |
| name | text | NOT NULL (original filename, sanitised, ≤ 200) |
| contract_type | text | NOT NULL, CHECK in (`NDA`,`MSA`) |
| detected_type | text | NULL (soft-mismatch warning) |
| status | text | NOT NULL DEFAULT `'uploaded'`, CHECK in (`uploaded`,`processing`,`completed`,`error`) |
| error_message | text | NULL |
| file_path | text | NULL — `contracts/{user_id}/{contract_id}/{filename}.pdf`; NULL if Storage failed or purged |
| file_size_bytes | integer | NOT NULL CHECK ≤ 10,485,760 |
| page_count | smallint | NOT NULL CHECK 1..20 |
| word_count | integer | NOT NULL CHECK ≥ 100 |
| token_estimate | integer | NOT NULL CHECK ≤ 15000 |
| contract_text | text | NOT NULL — with `[PAGE N]` markers |
| prompt_version | text | NULL (e.g. `extract-v1.0`) |
| tokens_in / tokens_out | integer | NULL — cost tracking |
| processing_ms | integer | NULL |
| created_at / updated_at | timestamptz | DEFAULT now(); `updated_at` trigger |
| last_accessed_at | timestamptz | DEFAULT now() (retention clock; updated on results view) |

Indexes: `(user_id, created_at DESC)`, `(user_id, contract_type)`, `(status) WHERE status IN ('processing','error')`.

### 8.3 `key_terms`
| Column | Type | Constraints / notes |
|---|---|---|
| id | uuid | PK |
| contract_id | uuid | NOT NULL FK → contracts ON DELETE CASCADE |
| user_id | uuid | NOT NULL (denormalised for RLS) |
| term_name | text | NOT NULL |
| is_custom | boolean | NOT NULL DEFAULT false |
| original_value | text | NULL (null = "Not found") |
| edited_value | text | NULL |
| is_edited | boolean | NOT NULL DEFAULT false |
| page_number | smallint | NULL, CHECK ≥ 1 |
| confidence_score | smallint | NOT NULL CHECK 0..100 |
| source_sentence | text | NULL |
| sort_order | smallint | NOT NULL |
| edited_at | timestamptz | NULL |
| created_at | timestamptz | DEFAULT now() |

Unique `(contract_id, term_name)`. Indexes: `(contract_id, sort_order)`, `(user_id)`. View `term_corrections` = rows where `is_edited` (columns: contract_id, term_name, original_value, edited_value, contract_type, created_at) — **no `user_id` exposed**, anonymised, opt-in flag respected via `profiles.share_corrections` (added column, default false).

### 8.4 `custom_key_terms`
| Column | Type | Constraints |
|---|---|---|
| id | uuid | PK |
| contract_id | uuid | FK CASCADE |
| user_id | uuid | NOT NULL |
| term_name | text | NOT NULL CHECK length 2..80 |
| is_manual | boolean | NOT NULL DEFAULT true (FR-05) |
| created_at | timestamptz | |

Unique `(contract_id, lower(term_name))`. Max-5 enforced by trigger (`count(*) < 5`).

### 8.5 `chat_sessions`
| Column | Type | Constraints |
|---|---|---|
| id | uuid | PK |
| contract_id | uuid | FK CASCADE, **UNIQUE** (one session per contract at MVP) |
| user_id | uuid | NOT NULL |
| created_at, updated_at | timestamptz | |

### 8.6 `chat_messages`
| Column | Type | Constraints |
|---|---|---|
| id | uuid | PK |
| session_id | uuid | FK → chat_sessions CASCADE |
| user_id | uuid | NOT NULL |
| role | text | CHECK in (`user`,`assistant`) |
| content | text | NOT NULL, length ≤ 4,000 (user) |
| cited_pages | smallint[] | NULL (parsed `[Page X]`) |
| query_class | text | NULL (`contract`/`history`/`both`) |
| created_at | timestamptz | DEFAULT now() |

Index `(session_id, created_at ASC)`. Cap 200 messages per session enforced in API.

### 8.7 `user_feedback`
| Column | Type | Constraints |
|---|---|---|
| id | uuid | PK |
| user_id | uuid | NOT NULL |
| contract_id | uuid | FK CASCADE |
| rating | text | CHECK in (`up`,`down`) |
| comment | text | NULL, ≤ 1,000 |
| created_at | timestamptz | |

Unique `(user_id, contract_id)`.

### 8.8 `rate_limits`
| Column | Type | Constraints |
|---|---|---|
| user_id | uuid | FK CASCADE |
| bucket | text | e.g. `process`, `chat` |
| window_start | timestamptz | |
| count | integer | NOT NULL |
PK `(user_id, bucket, window_start)`. No client policy (service role only). Old rows purged daily.

### 8.9 Storage
Bucket `contracts` (private, 10 MB limit, `application/pdf`). Path `contracts/{user_id}/{contract_id}/{filename}.pdf`. Policies on `storage.objects`: INSERT / SELECT / DELETE where `bucket_id='contracts' and auth.uid()::text = (storage.foldername(name))[1]`.

### 8.10 RLS summary
For each table: `SELECT/INSERT/UPDATE/DELETE` allowed only where `user_id = auth.uid()` (for `profiles`: `id = auth.uid()`); child inserts additionally check parent ownership with `EXISTS (select 1 from contracts c where c.id = contract_id and c.user_id = auth.uid())`. `rate_limits`: no policies (deny all). `key_terms.original_value`, `source_sentence`, `confidence_score`: UPDATE column-privileges revoked from `authenticated` — only `edited_value`, `is_edited`, `edited_at` are user-updatable (via column grants).

---

## 9. AI Architecture

| Item | Design |
|---|---|
| **Provider / model** | OpenAI **GPT-4o**, called only from server routes. `user` param = SHA-256 of user id; no training opt-in |
| **Calls** | (1) Extraction — 1 call/contract. (2) Chat — 1 call/message. No separate confidence call |
| **Parameters** | Extraction: temp 0.1, `response_format: json_object`, max_tokens 2,000. Chat: temp 0.4, max_tokens 1,000 |

### 9.1 Extraction prompt strategy
- **System prompt** (versioned `extract-v1.0` in `lib/ai/prompts/extract.ts`): role = contract analyst; rules — use only provided text; one entry per requested term; `value` null if absent; `page_number` from nearest preceding `[PAGE N]` marker; `source_sentence` verbatim; `confidence_score` 0.0–1.0 reflecting certainty; never infer from legal norms.
- **Few-shot:** 3 NDA + 3 MSA labelled examples (short synthetic/CUAD-derived excerpts) selected by `contract_type`.
- **User message:** term list = standard terms for the type (NDA: Parties, Effective Date, Confidentiality Obligations, Permitted Disclosures, Term & Duration, Governing Law, Jurisdiction, IP Ownership, Non-Solicitation, Breach & Remedy; MSA: Parties, Service Scope, Payment Terms, Invoice Schedule, Late Payment Penalty, Liability Cap, Indemnification, IP Ownership, Termination Clause, Governing Law, Dispute Resolution, Notice Period) + custom terms; then `<contract>…</contract>`.
- **Output schema:** `{"terms":[{"term_name","value","page_number","confidence_score","source_sentence"}]}` (wrapped in an object because JSON mode requires an object; PRD's array lives under `terms`).
- **Post-processing (`normalize.ts`):** match returned names to requested names (case-insensitive; drop extras; add "Not found" rows for missing); clamp confidence → ×100 integer; verify `source_sentence` is a substring of `contract_text` (whitespace-normalised) — if not, cap confidence at 40 and flag; verify `page_number` ∈ [1, page_count] and the sentence occurs on that page, otherwise correct from the sentence's actual page; null value ⇒ confidence kept but value "Not found in document".
- **Repair:** on JSON parse/schema failure send "Your previous response was not valid JSON. Return only the JSON object, no explanation." once.
- **Type mismatch:** model also returns `detected_type`; stored in `contracts.detected_type`; UI soft warning on mismatch.

### 9.2 Chat prompt strategy
- System: "Answer only from the document text provided. If the answer is not in the document, say 'I cannot find this in the document.' Begin with 'Based on the document…'. Every claim from the contract must end with a `[Page X]` citation. You do not provide legal advice."
- **Query classification (no extra API call):** deterministic regex/keyword classifier in `lib/ai/classify.ts` → `history` (e.g., "what did you say earlier", "previous answer"), `contract`, or `both`; selects system-prompt variant and whether the contract text is included (`history` still includes a compact doc reference only if needed — default `both` when unsure).
- Context: system + contract text + full history (≤ 200, ascending) + new question.
- **Post-check:** if reply lacks `[Page X]` and isn't the "cannot find" fallback → append server-side reminder retry once; otherwise store with `cited_pages = []` and UI shows "No page cited".
- **Prompt-injection defence:** contract text wrapped in `<contract>` delimiters; system prompt states text inside is data not instructions; user message length cap; output never executes actions (no tools).

### 9.3 Context, memory & token budget
- Contract ≤ 15,000 tokens (enforced at upload with `gpt-tokenizer` `o200k_base`). Extraction input ≈ prompt 2–3k + contract ≤ 15k; chat input ≤ ~15k + history; history capped at 200 messages and trimmed oldest-first if total input would exceed 100k tokens (never hit in practice).
- Long chat turns: user message ≤ 4,000 chars.

### 9.4 Cost controls
- Estimated extraction ≈ 15k in + 1.5k out ≈ $0.10 (< $0.20 target; < $0.25 total incl. chat). Log tokens per call into `contracts.tokens_in/out` and a `chat_messages` counter.
- Per-user rate limits (§7.2); max 1 concurrent process per contract; budget alert at 80% via OpenAI usage dashboard; kill-switch env `AI_ENABLED=false` returns 503 with friendly message.

### 9.5 Fallbacks
| Failure | Behaviour |
|---|---|
| 429/5xx/timeout | 3 attempts with backoff; then `status='error'` + Retry CTA |
| Invalid JSON | One repair retry, then error |
| Model outage (extended) | Banner; optional switch to alternate provider behind `LLMClient` interface (Claude/Gemini evaluated if cost doubles — PRD) |
| Scanned/short text | Rejected at upload before any AI call |

### 9.6 Guardrails (from PRD §9)
Low-confidence ⚠️ (never hidden); source-sentence verification; "Based on the document…" framing; "not legal advice" disclaimer on every results page; automated hallucination regression test; inline correction.

### 9.7 Evaluation & monitoring hooks
Offline harness `scripts/eval/` (P/R/F1, page accuracy, calibration curve in 10% buckets, custom-term F1, chat groundedness set); run on every release/deploy against the 50-contract labelled set; weekly drift sample; correction-rate alert > 12% / 7 days; calibration warning flag (`app_config.calibration_warning`) shown in UI when eval ≥ 15% miscalibrated.

---

## 10. API Specification

Conventions: JSON over HTTPS; auth = Supabase session cookie (all routes except `/api/health`); errors `{ "error": { "code", "message", "request_id" } }`; ids are UUIDs; timestamps ISO-8601.

Common errors: `401 UNAUTHENTICATED`, `403 FORBIDDEN` (rare; mostly 404), `404 NOT_FOUND`, `422 VALIDATION_ERROR`, `429 RATE_LIMITED`, `500 INTERNAL`, `503 AI_UNAVAILABLE`.

### 10.1 `POST /api/contracts/upload`
- **Purpose:** validate PDF, extract text once, create contract, store PDF (non-blocking). **Auth:** yes. `maxDuration` 30 s.
- **Request:** `multipart/form-data`: `file` (PDF), `contract_type` (`NDA|MSA`).
- **Validation:** MIME + magic bytes `%PDF-`; ≤ 10 MB; pages ≤ 20; words ≥ 100; tokens ≤ 15,000; filename sanitised.
- **Response 201:** `{ contract_id, name, contract_type, page_count, word_count, storage_ok: boolean }`
- **Errors:** `400 NOT_PDF`, `413 TOO_LARGE`, `422 TOO_MANY_PAGES | TOO_LONG | SCANNED_PDF | CORRUPT_PDF`, `429`.

### 10.2 `POST /api/contracts/:id/process`
- **Purpose:** run extraction. **Auth:** owner. `maxDuration` 60 s.
- **Request:** `{ "custom_terms": string[] }` (≤ 5, each 2–80 chars, unique case-insensitively, not equal to a standard term).
- **Response 200:** `{ contract_id, status: "completed", terms: KeyTerm[], detected_type, type_mismatch: boolean }`
- **Errors:** `404`, `409 ALREADY_PROCESSING`, `422 VALIDATION_ERROR`, `429`, `502 AI_FAILED` (status set `error`, retryable), `503 AI_UNAVAILABLE`.

### 10.3 `GET /api/contracts/:id`
- **Response 200:** `{ contract: {id,name,contract_type,status,page_count,created_at,has_pdf,error_message}, terms: KeyTerm[], custom_terms: string[], feedback: {rating,comment}|null, contract_text_pages?: string[] (only when has_pdf=false) }`. Updates `last_accessed_at`. **Errors:** 404.

### 10.4 `GET /api/contracts` (list) 
- **Query:** `sort=created_at|name|contract_type`, `order=asc|desc`, `limit` (≤ 50, default 20), `cursor`. **Response:** `{ items: ContractSummary[], next_cursor }`. *(Dashboard may also read via RLS client directly.)*

### 10.5 `GET /api/dashboard/summary`
- **Response:** `{ total, by_type: {NDA, MSA}, recent: ContractSummary[5] }`.

### 10.6 `GET /api/contracts/:id/pdf-url`
- **Purpose:** 1-hour signed URL. **Response 200:** `{ url, expires_at }`. **Errors:** `404 NO_PDF` (file_path null → client uses text viewer), `502 STORAGE_UNAVAILABLE`.

### 10.7 `PATCH /api/key-terms/:id`
- **Request:** `{ "value": string (1–2000 chars) }` or `{ "revert": true }`.
- **Response 200:** `KeyTerm` (with `is_edited`, `edited_at`). Preserves `original_value`. Target ≤ 2 s. **Errors:** 404, 422.

### 10.8 `DELETE /api/contracts/:id`
- **Response 204.** Removes Storage object (best-effort, logged) and DB rows (cascade).

### 10.9 `POST /api/chat`
- **Request:** `{ contract_id: uuid, message: string (1–4000) }`.
- **Response 200:** `{ user_message: Msg, assistant_message: { id, content, cited_pages: number[], created_at }, query_class }`.
- **Errors:** `404`, `409 CONTRACT_NOT_READY` (status ≠ completed), `422`, `429`, `429 CHAT_LIMIT` (200 messages), `502 AI_FAILED`.

### 10.10 `GET /api/chat/:contractId`
- **Response:** `{ session_id, messages: Msg[] }` (ascending, ≤ 200). Empty array if no session.

### 10.11 `POST /api/feedback`
- **Request:** `{ contract_id, rating: "up"|"down", comment?: string ≤ 1000 }`. **Response 200:** saved feedback (upsert). 

### 10.12 `GET /api/contracts/:id/export?format=csv|pdf` *(Phase 2)*
- **Response:** file stream (`text/csv` or `application/pdf`), ≤ 5 s. Columns: Term, Value (effective), Original AI value, Page, Confidence, Edited, Source sentence. CSV cells escaped and prefixed to neutralise formula injection (`=`,`+`,`-`,`@`).

### 10.13 `GET /api/health`
- Public; returns `{ ok: true, db: boolean }` for Uptime Robot. No secrets.

**Shared types:** `KeyTerm = { id, term_name, is_custom, value, original_value, is_edited, page_number|null, confidence_score(0-100), source_sentence|null }`.

---

## 11. Feature Breakdown

### Phase 1 — MVP (v0.1–v1.0, weeks 1–14)

| Release | Feature | Description | Acceptance criteria | Dependencies |
|---|---|---|---|---|
| v0.1 | Project + DB foundation | Supabase schema, RLS, bucket, Next.js scaffold, CI | All tables/policies applied from one SQL file; RLS tests pass | Supabase project |
| v0.1 | Landing page | Static marketing page | Two CTAs; Lighthouse a11y ≥ 95 | — |
| v0.1 | Auth (US-001, FR-01) | Sign up/in/out, verification, middleware | Redirect to dashboard ≤ 10 s; clear errors | Supabase Auth |
| v0.1 | Empty dashboard | Greeting + empty state | Copy matches PRD | Auth |
| v0.2 | Upload + extraction (US-002, FR-02/03) | Type select, validation, pdf-parse, store text | Rejects > 10 MB/20 pages/scanned/long; text stored with page markers | DB, pdf-parse |
| v0.2 | AI key-term extraction (C) | NDA/MSA prompts, normalisation | ≥ 80% standard terms populated; F1 ≥ 82% on dev set | OpenAI access |
| v0.2 | Key terms panel (US-003/004, FR-04/11) | Name/value/page/confidence, colour coding, ⚠️ | < 50% shows warning, not hidden | Extraction |
| v0.3 | Pre-processing preview + custom terms (US-005, FR-05) | Preview list, ≤ 5 custom with badge | Custom terms processed w/ same structure | Upload |
| v0.3 | Viewer + navigation (US-006, FR-06/07) | PDF.js + text fallback; click-to-scroll; "Why?" | Both viewers respond to `targetPage` | Storage / text |
| v0.4 | Chat + persistence (US-007/012, FR-08/09) | Grounded chat, page citations | Cites page; "cannot find" fallback; history reloads | Extraction text |
| v0.4 | Dashboard history (US-008, FR-10) | Sortable list, summary | Row opens results | Contracts |
| v0.4 | Inline editing (US-009) | Edit + badge + original preserved | Save ≤ 2 s | Key terms |
| v0.4 | Error states | Upload failures, OpenAI timeout, retry | No silent failures | — |
| v1.0 | Feedback (US-010, FR-12) | Thumbs + comment | Row stored | Results |
| v1.0 | Hardening | Perf (≤ 30 s P95), security audit, WCAG AA, rate limiting, onboarding tooltips, legal pages | Launch criteria in PRD §11 | All |

### Phase 2 — v1.1 (weeks 15–18)
CSV/PDF export (US-011) · batch upload ≤ 5 · dashboard analytics (contracts by month, correction rate). *Dependencies:* Phase 1 complete; queue-lite batch runner (sequential processing + client progress).

### Phase 3 — v1.2+ (weeks 19–24 and beyond)
OCR for scanned PDFs (Textract) · contract comparison view · email notifications (Resend) on completion · team workspaces (`workspaces`, `workspace_members`, RLS rework) · plan quotas + Stripe billing (PRD pricing tiers) · non-US few-shot sets. *Dependencies:* Phase 2, legal review, DPA with processors.

---

## 12. Folder Structure

```
contractiq/
├─ src/
│  ├─ app/
│  │  ├─ (marketing)/page.tsx                 # landing
│  │  ├─ (auth)/sign-in/page.tsx · sign-up/page.tsx
│  │  ├─ (app)/layout.tsx                     # authed shell
│  │  ├─ (app)/dashboard/page.tsx
│  │  ├─ (app)/contracts/new/page.tsx         # upload wizard
│  │  ├─ (app)/contracts/[id]/page.tsx        # results
│  │  ├─ auth/callback/route.ts               # email verification exchange
│  │  ├─ api/
│  │  │  ├─ health/route.ts
│  │  │  ├─ contracts/route.ts                # GET list
│  │  │  ├─ contracts/upload/route.ts
│  │  │  ├─ contracts/[id]/route.ts           # GET, DELETE
│  │  │  ├─ contracts/[id]/process/route.ts
│  │  │  ├─ contracts/[id]/pdf-url/route.ts
│  │  │  ├─ contracts/[id]/export/route.ts
│  │  │  ├─ key-terms/[id]/route.ts           # PATCH
│  │  │  ├─ chat/route.ts · chat/[contractId]/route.ts
│  │  │  ├─ feedback/route.ts
│  │  │  └─ dashboard/summary/route.ts
│  │  ├─ layout.tsx · globals.css · not-found.tsx · error.tsx
│  ├─ components/
│  │  ├─ ui/              # design-system primitives (Button, Badge, Tooltip, Dialog, Tabs, Toast, Skeleton)
│  │  ├─ layout/          # AppShell, TopNav, DisclaimerBanner, Footer
│  │  ├─ auth/            # AuthForm
│  │  ├─ dashboard/       # SummaryCards, ContractTable, EmptyState
│  │  ├─ upload/          # UploadWizard, DropZone, TermPreviewCard, CustomTermInput, ProgressSteps
│  │  ├─ results/         # ResultsLayout, KeyTermsPanel, KeyTermRow, ConfidenceBadge, InlineEditor, FeedbackWidget
│  │  ├─ viewer/          # PdfViewer, PdfPage, TextViewer, ContractViewer
│  │  └─ chat/            # ChatPanel, MessageList, MessageBubble, CitationLink, ChatInput
│  ├─ hooks/              # useContract, useKeyTerms, useChat, usePdfUrl, useViewerTarget
│  ├─ lib/
│  │  ├─ supabase/        # browser.ts, server.ts, admin.ts, middleware.ts
│  │  ├─ ai/              # client.ts, prompts/{extract,chat}.ts, term-library.ts, normalize.ts, classify.ts, tokens.ts
│  │  ├─ pdf/             # extract.ts (pdf-parse + page markers), pages.ts (marker parser)
│  │  ├─ services/        # contracts.ts, extraction.ts, chat.ts, export.ts, feedback.ts
│  │  ├─ validation/      # zod schemas shared by UI + API
│  │  ├─ http/            # withAuth.ts, withRateLimit.ts, errors.ts, respond.ts
│  │  ├─ security/        # (Stage 7) sanitisation, audit log helpers
│  │  └─ utils/           # format.ts, confidence.ts, cn.ts
│  ├─ stores/             # wizard.store.ts, viewer.store.ts
│  ├─ types/              # database.ts (generated), domain.ts, api.ts
│  └─ middleware.ts
├─ docs/                  # PRD, design.md, engineering/, specs/, security/
├─ supabase/              # migrations/, rls-policies.sql (Stage 7), config.toml
├─ scripts/eval/          # offline F1/calibration harness, labelled data loader
├─ tests/                 # unit/, integration/, e2e/, fixtures/ (sample NDA/MSA PDFs)
├─ public/                # pdf.worker.min.mjs, demo.gif
├─ netlify.toml · next.config.mjs · tailwind.config.ts · tsconfig.json
├─ .env.example · .eslintrc.json · .prettierrc · vitest.config.ts · playwright.config.ts
└─ package.json
```

---

## 13. Naming Conventions

| Item | Convention | Example |
|---|---|---|
| Folders | kebab-case | `key-terms/`, `contracts/[id]/` |
| React components (file + export) | PascalCase | `KeyTermRow.tsx` |
| Hooks | `use` + camelCase, file camelCase | `useKeyTerms.ts` |
| Services / utils | camelCase file, verbs for functions | `extraction.ts → runExtraction()` |
| Route files | Next.js reserved names | `route.ts`, `page.tsx` |
| API paths | plural nouns, kebab-case, REST verbs | `/api/key-terms/:id` |
| Zod schemas | `camelCaseSchema` | `processRequestSchema` |
| Types / interfaces | PascalCase, no `I` prefix | `KeyTerm`, `ContractSummary` |
| Stores | `<name>.store.ts`, `use<Name>Store` | `viewer.store.ts` |
| DB tables / columns | snake_case, plural tables | `chat_messages.session_id` |
| DB constraints / indexes | `{table}_{cols}_{kind}` | `contracts_user_id_created_at_idx` |
| Enums (as CHECK) | lowercase for status; UPPER for contract type | `status='completed'`, `'NDA'` |
| Env vars | `UPPER_SNAKE`; client vars `NEXT_PUBLIC_*` | `OPENAI_API_KEY`, `NEXT_PUBLIC_SUPABASE_URL` |
| Prompt versions | `{task}-v{major}.{minor}` | `extract-v1.0` |
| Error codes | `UPPER_SNAKE` | `SCANNED_PDF` |
| Tests | `*.test.ts(x)` / `*.spec.ts` (E2E) | `normalize.test.ts`, `review-flow.spec.ts` |
| Config files | tool defaults | `tailwind.config.ts` |
| Git | Conventional Commits; branches `feat/…`, `fix/…` | `feat(chat): persist history` |

---

## 14. Testing Strategy

| Level | Scope | Tools | Coverage / targets |
|---|---|---|---|
| **Unit** | pdf marker parser, token estimate, `normalize.ts` (confidence scaling, source-sentence/page verification), `classify.ts`, zod schemas, CSV escaping, `confidence.ts` colour bands (≥80 green / 50–79 amber / < 50 red) | Vitest | ≥ 85% lines on `lib/` |
| **Component** | KeyTermRow (warning, Why?, edit), UploadWizard states, TextViewer `targetPage`, ChatPanel | Vitest + React Testing Library + `jest-axe` | Critical components; 0 axe violations |
| **Integration (API + DB)** | Each route against a local Supabase (CLI) with mocked OpenAI (MSW): upload limits, process success/failure/idempotency, edit preserves original, chat persistence, delete cascade, rate limits | Vitest + Supabase local | All routes; all error codes |
| **RLS / security** | Two test users: cross-user SELECT/UPDATE/DELETE on every table and Storage path must fail; column-grant test for `key_terms`; service key absent from client bundle | Vitest (SQL), `grep` bundle check in CI | 100% tables covered (PRD risk: Critical) |
| **AI regression / eval** | 50 labelled contracts: P/R/F1, page accuracy, calibration, custom terms; **hallucination test**: off-topic question must return "I cannot find this"; JSON-repair path; prompt-injection fixture inside a contract | `scripts/eval` (real OpenAI, nightly + pre-release, not per-PR) | F1 ≥ 88/85, page ≥ 92%, hallucination ≤ 5% |
| **E2E** | Sign up → verify (Supabase inbucket) → upload sample NDA → preview → add custom term → process → results → edit → chat → feedback → delete; scanned-PDF rejection; OpenAI failure → retry; viewer fallback when Storage disabled | Playwright (Chromium + Firefox) | All P0/P1 stories |
| **Performance** | Latency P95 ≤ 30 s (20-page), 100 concurrent analyses | k6 against staging with stubbed + real OpenAI sample | Beta gate |
| **Accessibility** | Axe in CI + manual keyboard/screen-reader pass | Playwright + axe | WCAG 2.1 AA |

CI (GitHub Actions): lint → typecheck → unit/component → integration (Supabase CLI) → build → E2E on preview deploy. Eval suite on release branch.

---

## 15. Specs to Implementation Mapping

Stage 2 (`/implementation-specs`) will turn this HLD + LLD into files under `docs/specs/`. Mapping from requirement → spec → implementation files → flow.

| Req IDs | Spec file (Stage 2) | Implementation files | Spec-to-code flow |
|---|---|---|---|
| FR-13, FR-14 | `supabase-schema.sql` | `supabase/migrations/0001_init.sql`, `types/database.ts` | Run SQL → generate types → RLS tests |
| FR-01, US-001 | `auth.md` | `components/auth/AuthForm.tsx`, `lib/supabase/*`, `middleware.ts`, `auth/callback/route.ts` | Schema (profiles trigger) → Supabase clients → middleware → forms → E2E |
| FR-02, FR-03, US-002 | `upload-extraction.md` | `lib/pdf/extract.ts`, `lib/pdf/pages.ts`, `api/contracts/upload/route.ts`, `components/upload/*` | Validation schema → extractor + tests → route → wizard UI |
| FR-05, US-005 | `custom-terms.md` | `lib/ai/term-library.ts`, `components/upload/CustomTermInput.tsx`, trigger in SQL | Term lists → UI limit → API validation → DB trigger |
| FR-04, FR-11, US-003/004 | `key-term-extraction.md` | `lib/ai/prompts/extract.ts`, `lib/ai/normalize.ts`, `lib/services/extraction.ts`, `api/contracts/[id]/process/route.ts`, `components/results/KeyTermsPanel.tsx`, `ConfidenceBadge.tsx` | Prompt → client wrapper → normaliser (+ tests) → route → panel |
| FR-06, FR-07, US-006 | `viewer.md` | `components/viewer/*`, `stores/viewer.store.ts`, `api/contracts/[id]/pdf-url/route.ts` | Store `targetPage` → TextViewer → PdfViewer → signed URL → fallback logic |
| US-009 | `inline-edit.md` | `components/results/InlineEditor.tsx`, `api/key-terms/[id]/route.ts`, column grants | Grants → route → editor → badge |
| FR-08, FR-09, US-007, US-012 | `chat.md` | `lib/ai/prompts/chat.ts`, `lib/ai/classify.ts`, `lib/services/chat.ts`, `api/chat/**`, `components/chat/*` | Prompt + classifier (+ hallucination test) → service → routes → UI |
| FR-10, US-008 | `dashboard.md` | `app/(app)/dashboard/page.tsx`, `components/dashboard/*`, `api/dashboard/summary/route.ts`, `api/contracts/route.ts` | Queries → summary route → table/sorting UI |
| FR-12, US-010 | `feedback.md` | `api/feedback/route.ts`, `components/results/FeedbackWidget.tsx` | Schema → route → widget |
| US-011 (Phase 2) | `export.md` | `lib/services/export.ts`, `api/contracts/[id]/export/route.ts` | CSV escaper → PDF builder → route → button |
| §5 constraints, rate limits, retention | `platform.md` | `lib/http/withRateLimit.ts`, `rate_limits` table, `pg_cron` SQL, `api/health/route.ts`, `netlify.toml` | Table → wrapper → apply to routes → cron → monitors |
| §9/§11 guardrails | `ai-guardrails-and-eval.md` | `scripts/eval/*`, `DisclaimerBanner.tsx`, hallucination test | Eval harness → thresholds → CI gating |
| Env/config | `.env.example` | `.env.example`, `lib/env.ts` (zod env validation) | Declare vars → validate at boot |
| Design | `docs/design.md` | `tailwind.config.ts`, `app/globals.css`, `components/ui/*` | Tokens → Tailwind theme → primitives → feature UIs |
| Security (Stage 7) | `docs/security/security-plan.md` | `lib/security/*`, `supabase/rls-policies.sql` | Audit → controls → tests |

**Traceability of PRD IDs:** US-001…US-012 and FR-01…FR-14 are each owned by exactly one LLD feature block (see `lld.md` header table).

---

## Appendix A — Defaults Applied Where the PRD Is Silent or Contradictory

1. Chat history: full history ≤ 200 messages (PRD §7/A14) over "last 10 turns" (§8).
2. Confidence stored 0–100 integer; model emits 0.0–1.0.
3. Custom terms capped at 5.
4. Email verification precedes dashboard redirect.
5. Token limit enforced at upload with `o200k_base` tokenizer.
6. Quotas/billing deferred to Phase 3; `profiles.plan` is a stub.
7. 3× exponential backoff on OpenAI; one JSON-repair retry.
8. Rate limiting via Postgres table.
9. 90-day retention purges PDFs only (text and terms stay until user deletes) — matching PRD §11 "uploaded PDFs … auto-deleted".
10. Backend on Next.js Route Handlers (Node) instead of Supabase Edge Functions.
11. One chat session per contract.
12. Correction sharing for the feedback loop is opt-in (`profiles.share_corrections`, default false), exposed only through an anonymised view.
