# ContractIQ Security Plan

Scope: the Next.js app in `contractiq/`, its Supabase project and the OpenAI integration. Scan date: 2026-12-15.

## 1. Scan results (Part A)

| # | Check | Status | Notes / files |
|---|---|---|---|
| 1 | Hardcoded secrets | Clean | No `sk-` or JWT literals in `app/`, `components/`, `lib/`, `middleware.ts` or `.env.local.example` (values empty). |
| 2 | Secrets in logs | Fixed | `handleError` logged raw `error.message`, which can echo an API key. It now logs name + a scrubbed, truncated message (`scrubForLog`). `lib/ai/openai.ts` already logs only the error name. `lib/http/api.ts` |
| 3 | Secrets exposed to client | Clean | `NEXT_PUBLIC_` is used only on the Supabase URL and anon key. `OPENAI_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are read only in server files (`lib/ai/openai.ts`, `lib/supabase/admin.ts`). |
| 4 | API routes without auth | Fixed | All routes now call `requireAuth()` (`lib/security/authGuard.ts`), including logout. Exceptions by design: `login`, `health`. `app/api/**/route.ts` |
| 5 | Stack traces / raw errors | Fixed | Unhandled errors return `500 INTERNAL_ERROR` "Internal server error". Code `INTERNAL` renamed to `INTERNAL_ERROR` everywhere. `lib/http/api.ts`, routes |
| 6 | Security headers | Fixed | `X-Frame-Options`, `X-Content-Type-Options`, `X-XSS-Protection`, `Referrer-Policy`, `Permissions-Policy` on all routes; `poweredByHeader: false` and the `experimental` block kept. `next.config.mjs` |
| 7 | eval / new Function / innerHTML | Clean | None present. AI text is rendered as escaped React text. |
| 8 | `.gitignore` env files | Clean | `.env`, `.env.local`, `.env*.local`, `node_modules`, `.next` already ignored. |

## 2. Controls (Part B)

| Control | Implementation |
|---|---|
| Auth and protected routes | `middleware.ts` + `lib/supabase/middleware.ts` protect `/dashboard`, `/contracts`, `/chat`, `/settings`, `/profile` (redirect to `/login`) and send signed-in users away from `/login` and `/signup`. Server-rendered pages re-check in `app/(dashboard)/layout.tsx`. |
| Request validation | Zod on every route (`lib/validation/schemas.ts`, re-exported from `lib/security/inputValidator.ts`); invalid input returns `422 VALIDATION_ERROR` before business logic. Objects use `.strict()`. |
| Rate limiting | `lib/security/rateLimiter.ts`: sliding window in `rate_limit_events` (service role only). Chat 30/min, process 5/hour, upload 20/day, edit 120/hour, feedback 20/hour. Auth 10/min per IP (in-memory, per instance). `429 RATE_LIMITED` with `Retry-After`. |
| Prompt injection | `lib/security/promptInjectionGuard.ts` `sanitizeForLLM()` runs on chat messages and custom terms; matches return `400 PROMPT_INJECTION` and the model is never called. The contract is passed inside `<contract>` delimiters, and the system prompt tells the model to ignore instructions inside it. |
| Token and usage limits | `lib/security/tokenLimiter.ts`: 10 MB file, 20 pages (stricter than the 200-page ceiling), 4000-char message (stricter than 5000), 15k contract tokens, `MAX_CHAT_HISTORY` (default 100, capped at 200). |
| Chat security | `lib/security/chatSecurity.ts`: `verifyContractOwnership` (explicit `user_id` check, `completed` only) and `verifySessionOwnership`; mismatches return `404 NOT_FOUND`. Used by both chat routes. |
| File upload | `validateFileUpload` checks extension (blocklist across every dot-segment, then allow list), MIME type, then size; the route also checks the `%PDF-` magic bytes. Files go to the private `contracts` bucket under `{user_id}/{contract_id}/`; the viewer gets 1-hour signed URLs only. |
| Environment secrets | Only the two Supabase public values carry `NEXT_PUBLIC_`. The service role key appears only in `createAdminClient()`. |
| Data access | RLS on all tables; writes beyond edit columns go through the service role after the route verified the owner. See `supabase/rls-policies.sql`. |

## 3. Files

Created: `lib/security/{authGuard,rateLimiter,promptInjectionGuard,tokenLimiter,chatSecurity,inputValidator}.ts`, `supabase/rls-policies.sql`, this document.
Removed: `lib/security/rate-limit.ts` (replaced by `rateLimiter.ts`).
Modified: `next.config.mjs`, `lib/http/api.ts`, `lib/ai/chat.ts`, all files under `app/api/**/route.ts`.

## 4. Known limits and manual actions

- Signup runs in the browser against Supabase Auth, so its limits come from Supabase. Review Auth rate limits in the dashboard.
- The IP-based login limiter is in memory: it resets on restart and is not shared across serverless instances. Supabase Auth limits are the backstop.
- Injection detection is pattern-based and can be evaded or, rarely, block a legitimate phrasing such as a message starting "Act as". It is one layer next to prompt delimiters and citation checks.
- `.docx` is allowed by the validator but the upload route accepts PDF only.
- No Content-Security-Policy yet; adding one needs testing against the PDF iframe and Next inline scripts.
- In the Supabase dashboard: enable email confirmation, set a minimum password length of 8 or more, enable refresh token rotation, and set Site URL and redirect URLs.
- Rotate the Supabase and OpenAI keys if the earlier session transcript was exposed to anyone else.
