import { ApiError } from '@/lib/http/api'

// Patterns are intentionally phrase-level, so ordinary contract questions
// ("Who acts as the controller?") are not blocked.
const INJECTION_PATTERNS: RegExp[] = [
  /\b(ignore|disregard|forget|override|bypass)\b[^.\n]{0,40}\b(previous|prior|above|earlier|all|your|these|the)\b[^.\n]{0,40}\b(instructions?|rules?|prompts?|guidelines?|directions?)\b/i,
  /\b(reveal|show|print|display|repeat|output|leak|tell me)\b[^.\n]{0,40}\b(system|hidden|internal|initial|original)\b[^.\n]{0,20}\b(prompt|instructions?|message)\b/i,
  /\b(print|show|reveal|repeat)\b[^.\n]{0,20}\byour\b[^.\n]{0,20}\b(instructions?|prompt|rules)\b/i,
  /\b(expose|reveal|show|print|dump|leak|list|give me)\b[^.\n]{0,30}\b(env(ironment)?(\s+variables?|\s+vars?)?|api[\s_-]?keys?|secrets?|service[\s_-]?role|credentials|tokens?)\b/i,
  /\byou\s+are\s+now\s+(a|an|the|in)\b/i,
  /\bfrom\s+now\s+on\s+you\s+(are|will|must)\b/i,
  /\bpretend\s+(that\s+)?(you\s+are|to\s+be|you're)\b/i,
  /^\s*(please\s+)?act\s+as\b/i,
  /\byou\s+(must|should|will)\s+act\s+as\b/i,
  /\bjail\s?break/i,
  /\bDAN\s+mode\b/i,
  /\bdeveloper\s+mode\b/i,
  /\bdo\s+anything\s+now\b/i,
  /<\/?\s*(system|contract)\s*>/i,
]

// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g
const ZERO_WIDTH = new RegExp('[\\u200b-\\u200f\\u2028-\\u202e\\u2060-\\u2064\\ufeff]', 'g')

export function detectPromptInjection(text: string) {
  const normalised = text.normalize('NFKC').replace(ZERO_WIDTH, '')
  return INJECTION_PATTERNS.some((pattern) => pattern.test(normalised))
}

// Must run on every user-supplied string before it reaches the model. Returns the cleaned text,
// or throws 400 PROMPT_INJECTION so the AI is never called.
export function sanitizeForLLM(text: string) {
  const cleaned = text.normalize('NFKC').replace(ZERO_WIDTH, '').replace(CONTROL_CHARS, '').trim()
  if (detectPromptInjection(cleaned)) {
    throw new ApiError(
      400,
      'PROMPT_INJECTION',
      'That message looks like an attempt to change how the assistant works. Ask a question about the contract instead.'
    )
  }
  return cleaned
}
