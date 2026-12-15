import { ApiError } from '@/lib/http/api'
import { assertFileSize } from '@/lib/security/tokenLimiter'

export * from '@/lib/validation/schemas'

export const ALLOWED_EXTENSIONS = ['pdf', 'docx'] as const
export const BLOCKED_EXTENSIONS = [
  'exe', 'js', 'mjs', 'cjs', 'php', 'zip', 'sh', 'bat', 'cmd', 'py', 'rb', 'ps1',
] as const

const MIME_BY_EXTENSION: Record<string, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
}

// Order: extension (blocklist, then allow list), MIME type, size.
// `allowed` lets a route accept a subset (ContractIQ only extracts text from PDFs).
export function validateFileUpload(
  file: { name: string; type: string; size: number },
  allowed: readonly string[] = ALLOWED_EXTENSIONS
) {
  const parts = file.name.toLowerCase().split('.').slice(1)
  const extension = parts[parts.length - 1] ?? ''

  // Every dot-segment is checked so "invoice.php.pdf" cannot slip through.
  if (parts.some((part) => (BLOCKED_EXTENSIONS as readonly string[]).includes(part))) {
    throw new ApiError(400, 'FILE_TYPE_BLOCKED', 'This file type is not allowed.')
  }
  if (!allowed.includes(extension)) {
    throw new ApiError(400, 'NOT_PDF', 'Upload a PDF file.')
  }
  if (file.type !== MIME_BY_EXTENSION[extension]) {
    throw new ApiError(400, 'NOT_PDF', 'This file is not a valid PDF.')
  }
  if (file.size === 0) {
    throw new ApiError(400, 'NOT_PDF', 'This file is empty.')
  }
  assertFileSize(file.size)
  return { extension }
}
