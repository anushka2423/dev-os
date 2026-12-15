# 01 — Authentication (US-001, FR-01)

**Depends on:** `supabase-schema.sql` (profiles + trigger).

## Files
- `app/(auth)/login/page.tsx`, `app/(auth)/signup/page.tsx` — server pages rendering `components/auth/auth-form.tsx` (client) with a sanitised `next` search param.
- `components/auth/auth-form.tsx` — mode `login | signup`; fields email + password (min 8); show/hide password; inline errors; submitting state.
- `components/auth/sign-out-button.tsx` — POSTs `/api/auth/logout`, then `router.replace('/')`.
- `app/api/auth/login/route.ts` — `POST {email, password}` → `supabase.auth.signInWithPassword` (server client sets cookies). `200 {ok:true}`; `401 INVALID_CREDENTIALS`; `403 EMAIL_NOT_CONFIRMED`; `422 VALIDATION_ERROR`.
- `app/api/auth/logout/route.ts` — `POST` → `signOut()`; `200 {ok:true}`.
- `app/auth/callback/route.ts` — `GET ?code=&next=` → `exchangeCodeForSession`; redirect to a same-origin `next` (default `/dashboard`); on failure redirect `/login?error=callback`.
- `middleware.ts` / `lib/supabase/middleware.ts` (scaffolded) protect `/dashboard`, `/contracts`; signed-in users are redirected away from `/login` and `/signup`.
- `app/(dashboard)/layout.tsx` — authenticated shell: brand, nav (Dashboard, Review a contract), user email, sign-out, footer.

## Flow
- **Signup:** client `supabase.auth.signUp({ email, password, options: { emailRedirectTo: origin + '/auth/callback' } })` from `lib/supabase/client.ts`. If a session is returned → `/dashboard`. Otherwise show the **"Check your email"** state (also shown for already-registered emails, to avoid account enumeration).
- **Login:** POST `/api/auth/login`; success → `router.replace(next)` + `router.refresh()`.
- **`next` sanitising:** only values starting with a single `/` (not `//`, no `\`) are honoured.

## States
Loading (button spinner, fields disabled), error (`role="alert"` banner), success (check-email panel).

## Acceptance
Invalid credentials show "Email or password is incorrect"; unverified shows a verify-email message; protected routes redirect to `/login`; sign-out clears the session.
