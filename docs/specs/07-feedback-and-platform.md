# 07 — Feedback and platform concerns (US-010, FR-12, FR-13)

## Feedback
- `app/api/feedback/route.ts` — `POST { contract_id: uuid, rating: 'up'|'down', comment?: string(≤1000) }`; auth → Zod → rate-limit `feedback` → verify contract ownership (RLS select) → `upsert` into `user_feedback` on `(user_id, contract_id)` through the RLS client → `200 { rating, comment }`.
- `components/contracts/feedback-widget.tsx` — thumbs up/down (`aria-pressed`), optional comment with counter, submit, "Thanks for your feedback" status, prefilled from the saved row; failures keep the draft.

## Platform
- `lib/http/api.ts` — `ApiError`, `requireUser()`, `handleError()`, `ok()`, uuid helper.
- `lib/security/rate-limit.ts` — `enforceRateLimit(userId, action, limit, windowSeconds)` counting rows in `rate_limit_events` (admin), inserting one per allowed call; `429 RATE_LIMITED`.
- `lib/validation/schemas.ts` — shared Zod schemas.
- `lib/ai/*` and `lib/supabase/admin.ts` are server-only; the OpenAI key is never exposed to the browser.
- `app/api/health/route.ts` — `GET → { ok: true }`.
- `app/error.tsx`, `app/not-found.tsx`, `app/(dashboard)/**/loading.tsx` — global states.
- Security headers via `next.config.mjs` are handled in the security stage, not here.

## Not implemented here
90-day PDF retention job, export, Realtime streaming (see 00-conventions).
