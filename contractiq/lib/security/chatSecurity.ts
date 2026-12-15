import type { SupabaseClient } from '@supabase/supabase-js'
import { ApiError } from '@/lib/http/api'

// RLS already scopes these reads to the caller; the explicit user_id comparison is a second layer
// so a policy mistake can never expose another user's contract or conversation.

export async function verifyContractOwnership(
  supabase: SupabaseClient,
  userId: string,
  contractId: string,
  options: { requireCompleted?: boolean } = {}
) {
  const { data: contract } = await supabase
    .from('contracts')
    .select('id, user_id, contract_type, status, page_count, contract_text')
    .eq('id', contractId)
    .maybeSingle()

  if (!contract || contract.user_id !== userId) {
    throw new ApiError(404, 'NOT_FOUND', 'Contract not found.')
  }
  if (options.requireCompleted && contract.status !== 'completed') {
    throw new ApiError(409, 'CONTRACT_NOT_READY', 'Analyse this contract before chatting with it.')
  }
  return contract
}

export async function verifySessionOwnership(supabase: SupabaseClient, userId: string, contractId: string) {
  const { data: session } = await supabase
    .from('chat_sessions')
    .select('id, user_id')
    .eq('contract_id', contractId)
    .maybeSingle()

  if (session && session.user_id !== userId) {
    throw new ApiError(404, 'NOT_FOUND', 'Contract not found.')
  }
  return session ? { id: session.id as string } : null
}
