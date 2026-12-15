import { createClient } from '@/lib/supabase/server'
import { ApiError } from '@/lib/http/api'

// Verifies the session with Supabase (getUser validates the JWT, unlike getSession) and
// returns the RLS-scoped client plus the user. Throws a 401 ApiError that handleError() turns
// into the standard { error: { code, message } } response.
export async function requireAuth() {
  const supabase = createClient()
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()
  if (error || !user) {
    throw new ApiError(401, 'UNAUTHENTICATED', 'Please sign in to continue.')
  }
  return { supabase, user }
}
