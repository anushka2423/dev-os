import { ok } from '@/lib/http/api'

export const runtime = 'nodejs'

export function GET() {
  return ok({ ok: true })
}
