import { ApiError, handleError, ok, parseUuid } from '@/lib/http/api'
import { requireAuth } from '@/lib/security/authGuard'
import { verifyContractOwnership, verifySessionOwnership } from '@/lib/security/chatSecurity'
import { MAX_CHAT_MESSAGES } from '@/lib/constants'

export const runtime = 'nodejs'

export async function GET(_request: Request, { params }: { params: { contractId: string } }) {
  try {
    const contractId = parseUuid(params.contractId)
    const { supabase, user } = await requireAuth()

    await verifyContractOwnership(supabase, user.id, contractId)
    const session = await verifySessionOwnership(supabase, user.id, contractId)
    if (!session) return ok({ session_id: null, messages: [] })

    const { data: messages, error } = await supabase
      .from('chat_messages')
      .select('id, role, content, cited_pages, created_at')
      .eq('session_id', session.id)
      .order('created_at', { ascending: true })
      .limit(MAX_CHAT_MESSAGES)
    if (error) throw new ApiError(500, 'INTERNAL_ERROR', 'We could not load the conversation. Please try again.')

    return ok({ session_id: session.id, messages: messages ?? [] })
  } catch (error) {
    return handleError(error)
  }
}
