import { ApiError, handleError, ok, parseUuid, readJson } from '@/lib/http/api'
import { requireAuth } from '@/lib/security/authGuard'
import { enforceRateLimit } from '@/lib/security/rateLimiter'
import { keyTermPatchSchema } from '@/lib/validation/schemas'

export const runtime = 'nodejs'

const TERM_COLUMNS =
  'id, contract_id, term_name, is_custom, original_value, edited_value, is_edited, page_number, confidence_score, source_sentence, sort_order'

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  try {
    const id = parseUuid(params.id)
    const { supabase, user } = await requireAuth()
    const body = keyTermPatchSchema.parse(await readJson(request))

    const { data: term } = await supabase
      .from('key_terms')
      .select('id, original_value')
      .eq('id', id)
      .maybeSingle()
    if (!term) throw new ApiError(404, 'NOT_FOUND', 'Term not found.')

    await enforceRateLimit(user.id, 'edit')

    // Only edited_value, is_edited and edited_at are writable by users (column grants in the schema).
    // original_value is never touched, so the AI value is always preserved.
    const revert = 'revert' in body || body.value === term.original_value
    const update = revert
      ? { edited_value: null, is_edited: false, edited_at: null }
      : { edited_value: body.value, is_edited: true, edited_at: new Date().toISOString() }

    const { data, error } = await supabase
      .from('key_terms')
      .update(update)
      .eq('id', id)
      .select(TERM_COLUMNS)
      .single()
    if (error || !data) throw new ApiError(500, 'INTERNAL_ERROR', 'We could not save your change. Please try again.')

    return ok(data)
  } catch (error) {
    return handleError(error)
  }
}
