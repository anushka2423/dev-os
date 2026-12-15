# 00 — Conventions and deviations from the HLD/LLD

Read this first. It reconciles `docs/engineering/hld.md` and `lld.md` with the Fixed Stack in `CLAUDE.md` and the scaffold in `contractiq/`. Where they differ, **this file wins**.

## Layout and stack
- App code lives only in `contractiq/`, with **no `src/`**; `@/*` maps to the `contractiq/` root.
- Dependencies are exactly those in `contractiq/package.json`. The HLD's TanStack Query, Zustand, Radix, react-hook-form, pdfjs-dist and gpt-tokenizer are **not used**:
  - Client state: React `useState`/`useReducer` + `fetch` + `router.refresh()`.
  - Token estimate: `Math.ceil(characters / 4)`.
  - PDF viewing: the browser's native PDF viewer in an `<iframe>` on a 1-hour signed URL (`#page=N` to navigate), plus a text viewer built from `contracts.contract_text`.
- Pages that read data are Server Components using `lib/supabase/server.ts`; mutations go through `app/api/**` route handlers.
- The HLD's `GET /api/contracts`, `GET /api/contracts/:id` and `GET /api/dashboard/summary` are **not built**: the dashboard and results pages query Supabase directly under RLS.
- Out of scope in this build: CSV/PDF export (US-011), batch upload, billing, 90-day retention cron, Realtime streaming.

## Database
`docs/specs/supabase-schema.sql` is authoritative. Tables: `profiles`, `contracts`, `custom_key_terms`, `key_terms`, `chat_sessions`, `chat_messages`, `user_feedback`, `rate_limit_events`. Storage bucket `contracts` (private, 10 MB, PDF). Object path inside the bucket: `{user_id}/{contract_id}/{filename}.pdf`.

Write model: the browser/RLS client may **read** everything it owns, **delete** its contracts, **update** `key_terms.edited_value|is_edited|edited_at`, and **upsert** its `user_feedback`. All other writes (contracts, custom terms, extracted key terms, chat messages, rate-limit events, Storage uploads) use `createAdminClient()` after the route has authenticated the user and verified ownership through the RLS client.

## API rules (every route)
1. `export const runtime = 'nodejs'`.
2. Authenticate first (`requireUser()`), then validate input with Zod, then rate-limit, then act.
3. Failure body: `{ "error": { "code": string, "message": string } }`; never stack traces; unexpected errors become `500 INTERNAL`.
4. Ownership failures return `404 NOT_FOUND` (no existence leak).
5. Route params that are ids are validated as UUIDs.

Shared error codes: `UNAUTHENTICATED 401`, `NOT_FOUND 404`, `VALIDATION_ERROR 422`, `RATE_LIMITED 429`, `AI_UNAVAILABLE 503`, `AI_FAILED 502`, `INTERNAL 500`.

## Rate limits (table `rate_limit_events`)
`upload` 10/hour · `process` 20/hour · `chat` 30/10 min · `edit` 120/hour · `feedback` 20/hour · `login` handled by Supabase.

## UI rules
- Tailwind semantic tokens only (`surface-*`, `content-*`, `line`, `brand`, `success`, `danger`, `warning`, `accent`, `text-h1…h5`, `text-body-lg`, `text-body-sm`, `rounded-badge|button|input|card|modal`). No raw hex.
- Every screen has loading, empty and error states. Every interactive element has hover, `focus-visible`, disabled and (where async) loading states.
- Confidence bands: ≥ 80 high (success), 50–79 medium (warning), < 50 low (danger, ⚠ icon + non-dismissible text). Colour is never the only signal.
- Disclaimer on every results page: "This is an AI-assisted review tool, not legal advice. Always verify critical terms with a qualified lawyer." Footer: "Powered by OpenAI GPT-4o".

## Defaults chosen where the PRD conflicts
Chat sends up to `MAX_CHAT_HISTORY` (default 100, hard cap 200) previous messages; a session stops accepting messages at 200. Custom terms max 5. Confidence is stored as an integer 0–100.
