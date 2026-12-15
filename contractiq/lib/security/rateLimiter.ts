import { createAdminClient } from '@/lib/supabase/admin'
import { ApiError } from '@/lib/http/api'

export const RATE_LIMITS = {
  auth: { limit: 10, windowSeconds: 60 },
  chat: { limit: 30, windowSeconds: 60 },
  process: { limit: 5, windowSeconds: 3600 },
  upload: { limit: 20, windowSeconds: 86_400 },
  edit: { limit: 120, windowSeconds: 3600 },
  feedback: { limit: 20, windowSeconds: 3600 },
} as const

export type RateLimitAction = Exclude<keyof typeof RATE_LIMITS, 'auth'>

function limited(retryAfterSeconds: number) {
  const seconds = Math.max(1, Math.ceil(retryAfterSeconds))
  return new ApiError(429, 'RATE_LIMITED', 'Too many requests. Please slow down and try again shortly.', {
    'Retry-After': String(seconds),
  })
}

// Sliding window over rate_limit_events. Service role only, so users cannot edit their own counts.
export async function enforceRateLimit(userId: string, action: RateLimitAction) {
  const { limit, windowSeconds } = RATE_LIMITS[action]
  const admin = createAdminClient()
  const since = new Date(Date.now() - windowSeconds * 1000).toISOString()

  const { data, count, error } = await admin
    .from('rate_limit_events')
    .select('created_at', { count: 'exact' })
    .eq('user_id', userId)
    .eq('action', action)
    .gte('created_at', since)
    .order('created_at', { ascending: true })
    .limit(1)

  if (error) {
    throw new ApiError(500, 'INTERNAL_ERROR', 'Internal server error')
  }
  if ((count ?? 0) >= limit) {
    const oldest = data?.[0]?.created_at ? new Date(data[0].created_at).getTime() : Date.now()
    throw limited((oldest + windowSeconds * 1000 - Date.now()) / 1000)
  }

  await admin.from('rate_limit_events').insert({ user_id: userId, action })
}

// Login has no user id yet, so it is limited per client IP. In-memory: this is a best-effort
// brake per server instance; Supabase Auth applies its own project-wide limits on top.
const authHits = new Map<string, number[]>()

export function enforceAuthRateLimit(request: Request) {
  const { limit, windowSeconds } = RATE_LIMITS.auth
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
  const key = forwarded || request.headers.get('x-real-ip') || 'unknown'
  const now = Date.now()
  const recent = (authHits.get(key) ?? []).filter((time) => now - time < windowSeconds * 1000)

  if (recent.length >= limit) {
    authHits.set(key, recent)
    throw limited((recent[0] + windowSeconds * 1000 - now) / 1000)
  }
  recent.push(now)
  authHits.set(key, recent)

  if (authHits.size > 5000) {
    for (const [ip, times] of authHits) {
      if (times.every((time) => now - time >= windowSeconds * 1000)) authHits.delete(ip)
    }
  }
}
