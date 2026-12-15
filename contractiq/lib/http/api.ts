import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public headers?: Record<string, string>
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

export function errorResponse(status: number, code: string, message: string, headers?: Record<string, string>) {
  return NextResponse.json({ error: { code, message } }, { status, headers })
}

// Removes anything that looks like a credential before an error reaches the server log.
export function scrubForLog(value: string) {
  return value
    .replace(/sk-[A-Za-z0-9_-]{8,}/g, '[redacted]')
    .replace(/eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[redacted]')
    .slice(0, 200)
}

export function ok<T>(body: T, status = 200) {
  return NextResponse.json(body, { status })
}

// Converts any thrown value into the standard error body. Never leaks stack traces.
export function handleError(error: unknown) {
  if (error instanceof ApiError) {
    return errorResponse(error.status, error.code, error.message, error.headers)
  }
  if (error instanceof ZodError) {
    const first = error.issues[0]
    const where = first?.path.length ? `${first.path.join('.')}: ` : ''
    return errorResponse(422, 'VALIDATION_ERROR', `${where}${first?.message ?? 'Invalid request'}`)
  }
  console.error('Unhandled API error', error instanceof Error ? scrubForLog(`${error.name}: ${error.message}`) : 'unknown')
  return errorResponse(500, 'INTERNAL_ERROR', 'Internal server error')
}

const uuidSchema = z.string().uuid()

export function parseUuid(value: string) {
  const parsed = uuidSchema.safeParse(value)
  if (!parsed.success) {
    throw new ApiError(404, 'NOT_FOUND', 'Not found.')
  }
  return parsed.data
}

export async function readJson(request: Request) {
  try {
    return await request.json()
  } catch {
    throw new ApiError(422, 'VALIDATION_ERROR', 'Request body must be valid JSON.')
  }
}
