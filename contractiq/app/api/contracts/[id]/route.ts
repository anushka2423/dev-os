import { ApiError, handleError, parseUuid } from '@/lib/http/api'
import { requireAuth } from '@/lib/security/authGuard'
import { createAdminClient } from '@/lib/supabase/admin'

export const runtime = 'nodejs'

export async function DELETE(_request: Request, { params }: { params: { id: string } }) {
  try {
    const id = parseUuid(params.id)
    const { supabase } = await requireAuth()

    const { data: contract } = await supabase
      .from('contracts')
      .select('id, file_path')
      .eq('id', id)
      .maybeSingle()
    if (!contract) throw new ApiError(404, 'NOT_FOUND', 'Contract not found.')

    if (contract.file_path) {
      // Best effort: a leftover object is never reachable once the contract row is gone.
      await createAdminClient().storage.from('contracts').remove([contract.file_path])
    }

    const { error } = await supabase.from('contracts').delete().eq('id', id)
    if (error) throw new ApiError(500, 'INTERNAL_ERROR', 'We could not delete this contract. Please try again.')

    return new Response(null, { status: 204 })
  } catch (error) {
    return handleError(error)
  }
}
