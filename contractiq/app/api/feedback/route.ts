import { ApiError, handleError, ok, readJson } from '@/lib/http/api'
import { requireAuth } from '@/lib/security/authGuard'
import { enforceRateLimit } from '@/lib/security/rateLimiter'
import { feedbackRequestSchema } from '@/lib/validation/schemas'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireAuth()
    const { contract_id, rating, comment } = feedbackRequestSchema.parse(await readJson(request))

    const { data: contract } = await supabase.from('contracts').select('id').eq('id', contract_id).maybeSingle()
    if (!contract) throw new ApiError(404, 'NOT_FOUND', 'Contract not found.')

    await enforceRateLimit(user.id, 'feedback')

    const { data, error } = await supabase
      .from('user_feedback')
      .upsert(
        { user_id: user.id, contract_id, rating, comment: comment ? comment : null },
        { onConflict: 'user_id,contract_id' }
      )
      .select('rating, comment')
      .single()
    if (error || !data) throw new ApiError(500, 'INTERNAL_ERROR', 'We could not save your feedback. Please try again.')

    return ok(data)
  } catch (error) {
    return handleError(error)
  }
}
