import type { ParsedPage } from '@/types'

const MARKER = /(?:^|\n)\[PAGE (\d+)\]\n/

// Builds the stored contract text with [PAGE N] markers. Literal "[PAGE" inside a page body is
// neutralised so the contract itself cannot spoof a page marker.
export function buildContractText(pages: string[]) {
  return pages
    .map((text, index) => `[PAGE ${index + 1}]\n${text.replace(/\[PAGE/g, '[ PAGE')}`)
    .join('\n\n')
}

export function parsePages(contractText: string): ParsedPage[] {
  const parts = contractText.split(MARKER)
  const pages: ParsedPage[] = []
  // parts = [preamble, pageNumber, body, pageNumber, body, ...]
  for (let i = 1; i < parts.length; i += 2) {
    pages.push({ page: Number(parts[i]), text: parts[i + 1].trim() })
  }
  return pages
}

export function normalizeForMatch(value: string) {
  return value.replace(/\s+/g, ' ').trim().toLowerCase()
}

export function countWords(text: string) {
  const trimmed = text.trim()
  return trimmed ? trimmed.split(/\s+/).length : 0
}

export function estimateTokens(text: string) {
  return Math.ceil(text.length / 4)
}
