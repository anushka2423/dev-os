import { ApiError, handleError, ok, parseUuid, readJson } from '@/lib/http/api'
import { requireAuth } from '@/lib/security/authGuard'
import { enforceRateLimit } from '@/lib/security/rateLimiter'
import { processRequestSchema } from '@/lib/validation/schemas'
import { sanitizeForLLM } from '@/lib/security/promptInjectionGuard'
import { createAdminClient } from '@/lib/supabase/admin'
import { isStandardTermName, standardTermNames } from '@/lib/ai/term-library'
import { runExtraction } from '@/lib/ai/extraction'
import { PROCESSING_STALE_MS } from '@/lib/constants'
import type { ContractType } from '@/types'

export const runtime = 'nodejs'
export const maxDuration = 60

const TERM_COLUMNS =
  'id, contract_id, term_name, is_custom, original_value, edited_value, is_edited, page_number, confidence_score, source_sentence, sort_order'

export async function POST(request: Request, { params }: { params: { id: string } }) {
  try {
    const id = parseUuid(params.id)
    const { supabase, user } = await requireAuth()
    const parsedBody = processRequestSchema.parse(await readJson(request))
    // Custom terms are interpolated into the extraction prompt, so they get the same guard as chat.
    const custom_terms = parsedBody.custom_terms.map((term) => sanitizeForLLM(term))

    const { data: contract } = await supabase
      .from('contracts')
      .select('id, contract_type, status, page_count, contract_text, detected_type, updated_at')
      .eq('id', id)
      .maybeSingle()
    if (!contract) throw new ApiError(404, 'NOT_FOUND', 'Contract not found.')

    if (contract.status === 'completed') {
      const { data: terms } = await supabase
        .from('key_terms')
        .select(TERM_COLUMNS)
        .eq('contract_id', id)
        .order('sort_order')
      return ok({
        contract_id: id,
        status: 'completed',
        terms: terms ?? [],
        type_mismatch: contract.detected_type !== null && contract.detected_type !== contract.contract_type,
      })
    }

    const processingFresh =
      contract.status === 'processing' && Date.now() - new Date(contract.updated_at).getTime() < PROCESSING_STALE_MS
    if (processingFresh) {
      throw new ApiError(409, 'ALREADY_PROCESSING', 'This contract is already being analysed.')
    }

    const seen = new Set<string>()
    for (const term of custom_terms) {
      const lowered = term.toLowerCase()
      if (seen.has(lowered)) throw new ApiError(422, 'VALIDATION_ERROR', `"${term}" is listed twice.`)
      if (isStandardTermName(term)) {
        throw new ApiError(422, 'VALIDATION_ERROR', `"${term}" is already included as a standard term.`)
      }
      seen.add(lowered)
    }

    await enforceRateLimit(user.id, 'process')

    const contractType = contract.contract_type as ContractType
    const requested = [
      ...standardTermNames(contractType).map((name) => ({ name, custom: false })),
      ...custom_terms.map((name) => ({ name, custom: true })),
    ]

    const admin = createAdminClient()
    const startedAt = Date.now()
    await admin.from('contracts').update({ status: 'processing', error_message: null }).eq('id', id)

    await admin.from('custom_key_terms').delete().eq('contract_id', id)
    if (custom_terms.length > 0) {
      const { error } = await admin
        .from('custom_key_terms')
        .insert(custom_terms.map((term_name) => ({ contract_id: id, user_id: user.id, term_name })))
      if (error) {
        await admin
          .from('contracts')
          .update({ status: 'error', error_message: 'We could not save your custom terms.' })
          .eq('id', id)
        throw new ApiError(500, 'INTERNAL_ERROR', 'We could not save your custom terms. Please try again.')
      }
    }

    try {
      const result = await runExtraction({
        userId: user.id,
        contractType,
        contractText: contract.contract_text,
        pageCount: contract.page_count,
        requested,
      })

      await admin.from('key_terms').delete().eq('contract_id', id)
      const { error: insertError } = await admin.from('key_terms').insert(
        result.terms.map((term) => ({ ...term, contract_id: id, user_id: user.id }))
      )
      if (insertError) throw new ApiError(500, 'INTERNAL_ERROR', 'We could not save the results. Please try again.')

      await admin
        .from('contracts')
        .update({
          status: 'completed',
          error_message: null,
          detected_type: result.detectedType,
          prompt_version: result.promptVersion,
          tokens_in: result.tokensIn,
          tokens_out: result.tokensOut,
          processing_ms: Date.now() - startedAt,
        })
        .eq('id', id)

      const { data: terms } = await admin
        .from('key_terms')
        .select(TERM_COLUMNS)
        .eq('contract_id', id)
        .order('sort_order')

      return ok({
        contract_id: id,
        status: 'completed',
        terms: terms ?? [],
        type_mismatch: result.detectedType !== null && result.detectedType !== contractType,
      })
    } catch (error) {
      const message =
        error instanceof ApiError ? error.message : 'We could not analyse this contract. Please try again.'
      await admin.from('contracts').update({ status: 'error', error_message: message }).eq('id', id)
      throw error
    }
  } catch (error) {
    return handleError(error)
  }
}
