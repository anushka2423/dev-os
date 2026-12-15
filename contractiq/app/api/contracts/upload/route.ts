import { randomUUID } from 'node:crypto'
import { ApiError, handleError, ok } from '@/lib/http/api'
import { requireAuth } from '@/lib/security/authGuard'
import { enforceRateLimit } from '@/lib/security/rateLimiter'
import { contractTypeSchema } from '@/lib/validation/schemas'
import { createAdminClient } from '@/lib/supabase/admin'
import { extractPdfPages } from '@/lib/pdf/extract'
import { buildContractText, countWords, estimateTokens } from '@/lib/pdf/pages'
import { validateFileUpload } from '@/lib/security/inputValidator'
import { assertPageCount, assertTokenBudget } from '@/lib/security/tokenLimiter'
import { safeFileName } from '@/lib/utils/format'
import { MIN_WORDS } from '@/lib/constants'

export const runtime = 'nodejs'
export const maxDuration = 30

const PDF_MAGIC = '%PDF-'

export async function POST(request: Request) {
  try {
    const { user } = await requireAuth()
    await enforceRateLimit(user.id, 'upload')

    let form: FormData
    try {
      form = await request.formData()
    } catch {
      throw new ApiError(400, 'NOT_PDF', 'Upload a PDF file.')
    }

    const contractType = contractTypeSchema.parse(form.get('contract_type'))
    const file = form.get('file')
    if (!(file instanceof File) || file.size === 0) {
      throw new ApiError(400, 'NOT_PDF', 'Upload a PDF file.')
    }
    validateFileUpload(file, ['pdf'])

    const buffer = Buffer.from(await file.arrayBuffer())
    if (buffer.subarray(0, PDF_MAGIC.length).toString('latin1') !== PDF_MAGIC) {
      throw new ApiError(400, 'NOT_PDF', 'This file is not a valid PDF.')
    }

    let extracted
    try {
      extracted = await extractPdfPages(buffer)
    } catch {
      throw new ApiError(
        422,
        'CORRUPT_PDF',
        'We could not read this PDF. It may be damaged or password protected.'
      )
    }

    assertPageCount(extracted.numPages)

    const contractText = buildContractText(extracted.pages)
    const wordCount = countWords(extracted.pages.join(' '))
    if (wordCount < MIN_WORDS) {
      throw new ApiError(422, 'SCANNED_PDF', 'Scanned PDFs are not supported yet.')
    }
    assertTokenBudget(estimateTokens(contractText))

    const id = randomUUID()
    const name = safeFileName(file.name)
    const admin = createAdminClient()

    const { error: insertError } = await admin.from('contracts').insert({
      id,
      user_id: user.id,
      name,
      contract_type: contractType,
      status: 'uploaded',
      file_size_bytes: file.size,
      page_count: extracted.numPages,
      word_count: wordCount,
      token_estimate: estimateTokens(contractText),
      contract_text: contractText,
    })
    if (insertError) {
      throw new ApiError(500, 'INTERNAL_ERROR', 'We could not save your contract. Please try again.')
    }

    // Storage is only used by the PDF viewer, so a failure here must not block the AI pipeline.
    let storageOk = false
    const path = `${user.id}/${id}/${name}`
    const { error: storageError } = await admin.storage
      .from('contracts')
      .upload(path, buffer, { contentType: 'application/pdf', upsert: false })
    if (!storageError) {
      const { error: pathError } = await admin.from('contracts').update({ file_path: path }).eq('id', id)
      storageOk = !pathError
    }

    return ok(
      {
        contract_id: id,
        name,
        contract_type: contractType,
        page_count: extracted.numPages,
        word_count: wordCount,
        storage_ok: storageOk,
      },
      201
    )
  } catch (error) {
    return handleError(error)
  }
}
