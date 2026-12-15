import { createClient } from '@/lib/supabase/server'
import { handleError, ok } from '@/lib/http/api'
import { requireAuth } from '@/lib/security/authGuard'

export const runtime = 'nodejs'

export async function POST() {
  try {
    await requireAuth()
    const supabase = createClient()
    await supabase.auth.signOut()
    return ok({ ok: true })
  } catch (error) {
    return handleError(error)
  }
}
