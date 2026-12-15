import { ApiError } from '@/lib/http/api'
import { MAX_CHAT_INPUT, MAX_CHAT_MESSAGES, MAX_FILE_BYTES, MAX_PAGES, MAX_TOKENS } from '@/lib/constants'

// Product limits are stricter than the security ceilings (10 MB file, 200 pages, 5000 chars).
export const MAX_FILE_SIZE_BYTES = MAX_FILE_BYTES
export const MAX_PAGE_COUNT = MAX_PAGES
export const MAX_MESSAGE_LENGTH = MAX_CHAT_INPUT
export const MAX_CONTRACT_TOKENS = MAX_TOKENS

// MAX_CHAT_HISTORY env var, default 100, never above the stored-message cap.
export function maxChatHistory() {
  const parsed = Number.parseInt(process.env.MAX_CHAT_HISTORY ?? '', 10)
  if (!Number.isFinite(parsed) || parsed < 1) return 100
  return Math.min(parsed, MAX_CHAT_MESSAGES)
}

export function assertFileSize(bytes: number) {
  if (bytes > MAX_FILE_SIZE_BYTES) {
    throw new ApiError(413, 'TOO_LARGE', 'This file is over 10 MB. Upload a smaller PDF.')
  }
}

export function assertPageCount(pages: number) {
  if (pages > MAX_PAGE_COUNT) {
    throw new ApiError(422, 'TOO_MANY_PAGES', `Contracts over ${MAX_PAGE_COUNT} pages are not supported yet.`)
  }
}

export function assertMessageLength(message: string) {
  if (message.length > MAX_MESSAGE_LENGTH) {
    throw new ApiError(422, 'VALIDATION_ERROR', `Message must be ${MAX_MESSAGE_LENGTH} characters or fewer.`)
  }
}

export function assertTokenBudget(estimatedTokens: number) {
  if (estimatedTokens > MAX_CONTRACT_TOKENS) {
    throw new ApiError(
      422,
      'TOO_LONG',
      'This contract is too long for the current version. Support for longer contracts is coming.'
    )
  }
}
