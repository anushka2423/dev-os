# 02 — Contract upload and text extraction (US-002, FR-02, FR-03)

**Depends on:** 01-auth, schema (`contracts`, Storage bucket).

## Files
- `lib/constants.ts` — limits: 10 MB, 20 pages, ≥ 100 words, ≤ 15,000 tokens, 5 custom terms.
- `lib/pdf/extract.ts` — `extractPdfPages(buffer): Promise<{ pages: string[]; numPages: number }>` using `pdf-parse/lib/pdf-parse.js` with a `pagerender` that collects text per page (max 21 pages parsed).
- `lib/pdf/pages.ts` — `buildContractText(pages)` (inserts `[PAGE N]` markers, neutralises literal `[PAGE` in bodies) and `parsePages(text)`.
- `types/pdf-parse.d.ts` — module declaration for `pdf-parse/lib/pdf-parse.js`.
- `app/api/contracts/upload/route.ts` — `POST multipart: file, contract_type (NDA|MSA)`.
- `components/contracts/upload-form.tsx` — type selector, drop zone, progress, errors.
- `app/(dashboard)/contracts/new/page.tsx`.

## Route algorithm
1. `requireUser` → rate-limit `upload` → parse form data (Zod on `contract_type`).
2. Validate: file present, `size ≤ 10 MB`, first bytes `%PDF-`.
3. `extractPdfPages`; `numPages ≤ 20`; words ≥ 100; estimated tokens ≤ 15,000.
4. `id = crypto.randomUUID()`; insert `contracts` (admin) with `status='uploaded'`, `contract_text`, counts.
5. Upload the PDF to Storage at `{user_id}/{id}/{safe_name}` (admin). **Non-blocking:** on failure keep `file_path = null`, return `storage_ok:false`.
6. `201 { contract_id, name, contract_type, page_count, word_count, storage_ok }`.

Errors: `NOT_PDF 400`, `TOO_LARGE 413`, `TOO_MANY_PAGES 422`, `TOO_LONG 422`, `SCANNED_PDF 422` ("Scanned PDFs are not supported yet"), `CORRUPT_PDF 422`, `RATE_LIMITED 429`, `VALIDATION_ERROR 422`.

## UI
Client pre-checks type (`.pdf`) and size; drag-over state; selected-file card with Remove; "Uploading and reading your PDF…" indeterminate indicator (no fake percentages); error banner with the specific message; success → `router.push('/contracts/{id}')`. Keyboard: drop zone is a real `<label>` around `<input type=file>`.

## Edge cases
Encrypted/corrupt PDF → `CORRUPT_PDF`; image-only PDF (< 100 words) → `SCANNED_PDF`; storage down → flow continues, text viewer is the fallback; unicode/path characters in filename are stripped to `[A-Za-z0-9._ -]`.
