# 06 — Dashboard and history (US-008, FR-10)

**Depends on:** 01-auth, 02-contract-upload.

## Files
- `app/(dashboard)/dashboard/page.tsx` — Server Component, reads `searchParams.sort` (`created_at|name|contract_type|status`) and `order` (`asc|desc`), validated with Zod (defaults `created_at desc`).
- `app/(dashboard)/dashboard/loading.tsx` — skeletons.
- `components/dashboard/summary-tiles.tsx` — total, NDA, MSA counts.
- `components/dashboard/contract-table.tsx` — sortable headers (links with `aria-sort`), status badge, actions.
- `components/dashboard/delete-contract-button.tsx` (client) — confirm dialog → `DELETE /api/contracts/{id}` → `router.refresh()`.
- `components/contracts/status-badge.tsx`.
- `app/api/contracts/[id]/route.ts` — `DELETE`: ownership via RLS, remove the Storage object (admin, best effort), delete the row (cascades terms, chat, feedback); `204`.

## Behaviour
Query `contracts` (id, name, contract_type, status, created_at; no `contract_text`), limit 200. Row click opens `/contracts/{id}`; `uploaded|error` rows show **Continue**/**Retry**. Empty state: "No contracts reviewed yet — upload your first contract to begin" + primary CTA. Query failure shows an error banner with a retry link. Status badges: Completed (success), Processing (brand), Error (danger), Uploaded (warning).
