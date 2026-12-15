import { ApiError, handleError, ok, parseUuid } from '@/lib/http/api'
import { requireAuth } from '@/lib/security/authGuard'
import { createAdminClient } from '@/lib/supabase/admin'
import { SIGNED_URL_SECONDS } from '@/lib/constants'

export const runtime = 'nodejs'

export async function GET(_request: Request, { params }: { params: { id: string } }) {
  try {
    const id = parseUuid(params.id)
    const { supabase } = await requireAuth()

    const { data: contract } = await supabase
      .from('contracts')
      .select('id, file_path')
      .eq('id', id)
      .maybeSingle()
    if (!contract) throw new ApiError(404, 'NOT_FOUND', 'Contract not found.')
    if (!contract.file_path) throw new ApiError(404, 'NO_PDF', 'The original PDF is not available.')

    const admin = createAdminClient()
    const { data, error } = await admin.storage
      .from('contracts')
      .createSignedUrl(contract.file_path, SIGNED_URL_SECONDS)
    if (error || !data) {
      throw new ApiError(502, 'STORAGE_UNAVAILABLE', 'The original PDF could not be loaded right now.')
    }

    await admin.from('contracts').update({ last_accessed_at: new Date().toISOString() }).eq('id', id)

    return ok({
      url: data.signedUrl,
      expires_at: new Date(Date.now() + SIGNED_URL_SECONDS * 1000).toISOString(),
    })
  } catch (error) {
    return handleError(error)
  }
}
