import { z } from 'zod'
import type { ParsedPage } from '@/types'
import { normalizeForMatch } from '@/lib/pdf/pages'

export const extractionResponseSchema = z.object({
  detected_type: z.string().optional().nullable(),
  terms: z.array(
    z.object({
      term_name: z.string(),
      value: z.string().nullable().optional(),
      page_number: z.number().nullable().optional(),
      confidence_score: z.number(),
      source_sentence: z.string().nullable().optional(),
    })
  ),
})

export type ExtractionResponse = z.infer<typeof extractionResponseSchema>

export type RequestedTerm = { name: string; custom: boolean }

export type NormalizedTerm = {
  term_name: string
  is_custom: boolean
  original_value: string | null
  page_number: number | null
  confidence_score: number
  source_sentence: string | null
  sort_order: number
}

const UNVERIFIED_CONFIDENCE_CAP = 40

// The model returns 0.0-1.0; values above 1 are treated as percentages. Stored as an integer 0-100.
export function toPercent(score: number) {
  if (!Number.isFinite(score)) return 0
  const percent = score <= 1 ? score * 100 : score
  return Math.max(0, Math.min(100, Math.round(percent)))
}

function findPageForSentence(sentence: string, pages: ParsedPage[]) {
  const needle = normalizeForMatch(sentence)
  if (!needle) return null
  const match = pages.find((page) => normalizeForMatch(page.text).includes(needle))
  return match ? match.page : null
}

export function normalizeExtraction(
  raw: ExtractionResponse,
  requested: RequestedTerm[],
  pages: ParsedPage[],
  pageCount: number
): NormalizedTerm[] {
  const byName = new Map<string, ExtractionResponse['terms'][number]>()
  for (const term of raw.terms) {
    const key = term.term_name.trim().toLowerCase()
    if (!byName.has(key)) byName.set(key, term)
  }

  return requested.map((request, index) => {
    const found = byName.get(request.name.toLowerCase())
    const base = { term_name: request.name, is_custom: request.custom, sort_order: index }

    if (!found) {
      return { ...base, original_value: null, page_number: null, confidence_score: 0, source_sentence: null }
    }

    const value = found.value?.trim() ? found.value.trim() : null
    const sentence = found.source_sentence?.trim() ? found.source_sentence.trim() : null
    let confidence = toPercent(found.confidence_score)
    let page = found.page_number && found.page_number >= 1 && found.page_number <= pageCount ? Math.round(found.page_number) : null

    if (value !== null) {
      const verifiedPage = sentence ? findPageForSentence(sentence, pages) : null
      if (verifiedPage !== null) {
        page = verifiedPage
      } else {
        confidence = Math.min(confidence, UNVERIFIED_CONFIDENCE_CAP)
      }
    }

    return {
      ...base,
      original_value: value,
      page_number: value === null ? null : page,
      confidence_score: confidence,
      source_sentence: value === null ? null : sentence,
    }
  })
}
