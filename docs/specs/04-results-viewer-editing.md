# 04 — Results page, key-terms panel, viewer and inline editing (US-003, US-004, US-006, US-009, FR-04, FR-06, FR-07, FR-11)

**Depends on:** 03-key-term-extraction.

## Files
- `app/(dashboard)/contracts/[id]/page.tsx` — Server Component: loads contract (without exposing more than needed), `key_terms`, feedback, parsed pages; renders `ContractProcessor` unless `status === 'completed'`, else `ResultsView`. `notFound()` when absent.
- `components/contracts/results-view.tsx` (client) — two panels; owns `target: { page, nonce, sentence? }`; right panel tabs **Key terms** / **Chat**.
- `components/contracts/contract-viewer.tsx` (client) — `PDF | Text` toggle; PDF = `<iframe src="{signedUrl}#page=N">` with "Open in new tab" fallback; Text = one `<section id="page-N">` per page, smooth-scrolls to `target.page` and highlights `target.sentence`.
- `components/contracts/key-terms-panel.tsx` — filters (All / Needs review / Edited / Custom), rows, "Why?" disclosure, page chip, inline editor.
- `components/contracts/confidence-badge.tsx`, `lib/utils/confidence.ts` (`confidenceBand`).
- `app/api/contracts/[id]/pdf-url/route.ts` — `GET` → `{ url, expires_at }` (1-hour signed URL, admin client after RLS ownership check); `404 NO_PDF` when `file_path` is null; updates `last_accessed_at`.
- `app/api/key-terms/[id]/route.ts` — `PATCH { value: string(1–2000) } | { revert: true }` through the RLS client (column grants allow only `edited_value`, `is_edited`, `edited_at`); a value equal to `original_value` is treated as a revert; rate-limit `edit`; returns the updated term.

## Behaviour
- Row: term name, effective value (`edited_value ?? original_value`, "Not found in document" when null), page chip (disabled when null), confidence badge `NN% High|Medium|Low`, Custom/Edited badges.
- Confidence < 50: ⚠ icon + text "Low confidence — we recommend verifying this in the document directly."; value never hidden; clicking the row's page chip also highlights the source sentence.
- Clicking a page chip sets `target` → both viewers react (`useEffect` on `target.nonce`).
- Edit: click value/Edit → textarea (Enter saves, Shift+Enter newline, Esc cancels), saving spinner, error banner on failure, "Revert to AI value" when edited. Original AI value is never overwritten.
- Summary banner: "N terms need verification" when any term < 50.
- Disclaimer banner always visible; mismatch banner when `detected_type` differs from `contract_type`.

## States
Loading (`loading.tsx` skeleton), empty terms ("No terms were found"), viewer errors fall back to the Text view; signed-URL errors show the fallback link.
