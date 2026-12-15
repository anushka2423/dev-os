# 03 — Preview, custom terms and AI key-term extraction (US-005, FR-04, FR-05)

**Depends on:** 02-contract-upload.

## Files
- `lib/ai/term-library.ts` — `STANDARD_TERMS: Record<'NDA'|'MSA', {name, description}[]>` (NDA 10, MSA 12, per PRD §4).
- `lib/ai/prompts.ts` — `EXTRACT_PROMPT_VERSION = 'extract-v1.0'`, system prompt, few-shot examples (3 NDA + 3 MSA), `buildExtractionMessages()`.
- `lib/ai/openai.ts` — server-only client, `callJson()` / `callText()` with 3 attempts, exponential backoff (1s, 2s), 20 s timeout, `user` = SHA-256 of the user id; throws `ApiError(503, 'AI_UNAVAILABLE')` when `OPENAI_API_KEY` is missing.
- `lib/ai/normalize.ts` — `normalizeExtraction()` (see below).
- `lib/ai/extraction.ts` — `runExtraction()` orchestrates prompt → call → one JSON-repair retry → normalise.
- `app/api/contracts/[id]/process/route.ts` — `POST { custom_terms: string[] }`, `maxDuration = 60`.
- `components/contracts/contract-processor.tsx` — preview + custom terms + progress + retry.

## Extraction contract
Model output (JSON mode, temp 0.1, max 2,000 tokens): `{ "detected_type": "NDA"|"MSA"|"OTHER", "terms": [{ "term_name", "value"|null, "page_number"|null, "confidence_score" 0–1, "source_sentence"|null }] }`.

`normalizeExtraction`: one row per requested term in order (standard then custom); names matched case-insensitively; missing → `original_value null`, confidence 0; confidence 0–1 scaled to 0–100 (values > 1 treated as percent), clamped, rounded; `source_sentence` must occur (whitespace/case-normalised) in the contract text — if found, `page_number` is set from the page that contains it; if not found or absent while a value exists, confidence is capped at 40; page numbers outside `1..page_count` become null.

## Route algorithm
Auth → UUID param → Zod body (≤ 5 terms, 2–80 chars, no control chars, case-insensitively unique, not a standard term name) → rate-limit `process` → load contract (RLS) → `completed`: return stored terms; `processing` updated < 90 s ago: `409 ALREADY_PROCESSING` → set `processing` (admin) → replace `custom_key_terms` → `runExtraction` → replace `key_terms` → set `completed` with `detected_type`, token counts, `prompt_version`, `processing_ms`. On failure: `status='error'`, user-safe `error_message`, `502 AI_FAILED` (retry allowed without re-upload).

Response: `{ contract_id, status:'completed', terms: KeyTerm[], type_mismatch: boolean }`.

## UI
Preview card lists standard terms with plain-English descriptions; "+ Add key term" input with `n/5` counter, Custom badge, remove buttons, duplicate/length errors; "Process contract" → 3 labelled steps (Reading text ✓, Analysing with AI, Compiling results); error panel with **Try again**. Status `processing` shows the progress state and a refresh action.

## Acceptance
Custom terms appear in results with the same structure; failures never lose the upload; prompt-injection text in terms is passed only as JSON data.
