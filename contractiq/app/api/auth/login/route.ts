import { createClient } from '@/lib/supabase/server'
import { ApiError, handleError, ok, readJson } from '@/lib/http/api'
import { enforceAuthRateLimit } from '@/lib/security/rateLimiter'
import { credentialsSchema } from '@/lib/validation/schemas'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  try {
    enforceAuthRateLimit(request)
    const { email, password } = credentialsSchema.parse(await readJson(request))
    const supabase = createClient()
    const { error } = await supabase.auth.signInWithPassword({ email, password })

    if (error) {
      if (error.code === 'email_not_confirmed') {
        throw new ApiError(403, 'EMAIL_NOT_CONFIRMED', 'Please verify your email address, then sign in.')
      }
      throw new ApiError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.')
    }
    return ok({ ok: true })
  } catch (error) {
    return handleError(error)
  }
}
