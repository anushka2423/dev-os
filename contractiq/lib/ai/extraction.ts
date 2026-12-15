import type { ContractType, DetectedType } from '@/types'
import { ApiError } from '@/lib/http/api'
import { parsePages } from '@/lib/pdf/pages'
import { callModel } from '@/lib/ai/agent'
import {
  EXTRACT_PROMPT_VERSION,
  JSON_REPAIR_PROMPT,
  buildExtractionSystemPrompt,
  buildExtractionUserPrompt,
} from '@/lib/ai/prompts'
import {
  extractionResponseSchema,
  normalizeExtraction,
  type ExtractionResponse,
  type NormalizedTerm,
  type RequestedTerm,
} from '@/lib/ai/normalize'

export type ExtractionResult = {
  terms: NormalizedTerm[]
  detectedType: DetectedType | null
  promptVersion: string
  tokensIn: number
  tokensOut: number
}

function parseResponse(content: string): ExtractionResponse | null {
  try {
    const fenced = /^\s*```(?:json)?\s*([\s\S]*?)\s*```\s*$/i.exec(content)
    let value: unknown = JSON.parse(fenced ? fenced[1] : content)
    // The agent may wrap its JSON as {"response": "<json>" | {...}, "citation": [], "reasoning": ""}.
    if (value && typeof value === 'object' && 'response' in value && !('terms' in value)) {
      const inner = (value as { response: unknown }).response
      value = typeof inner === 'string' ? JSON.parse(inner.replace(/^\s*```(?:json)?\s*|\s*```\s*$/gi, '')) : inner
    }
    const parsed = extractionResponseSchema.safeParse(value)
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}

function toDetectedType(value: string | null | undefined): DetectedType | null {
  const upper = value?.trim().toUpperCase()
  return upper === 'NDA' || upper === 'MSA' || upper === 'OTHER' ? upper : null
}

export async function runExtraction(params: {
  userId: string
  contractType: ContractType
  contractText: string
  pageCount: number
  requested: RequestedTerm[]
}): Promise<ExtractionResult> {
  const prompt = `INSTRUCTIONS:\n${buildExtractionSystemPrompt(params.contractType)}\n\n${buildExtractionUserPrompt(params.requested, params.contractText)}`
  const call = (text: string) => callModel({ text, timeoutMs: 28_000 })

  const first = await call(prompt)
  let tokensIn = first.usage.tokensIn
  let tokensOut = first.usage.tokensOut
  let parsed = parseResponse(first.content)

  if (!parsed) {
    // One automatic repair attempt before surfacing an error.
    const second = await call(`${prompt}\n\nPREVIOUS RESPONSE:\n${first.content}\n\n${JSON_REPAIR_PROMPT}`)
    tokensIn += second.usage.tokensIn
    tokensOut += second.usage.tokensOut
    parsed = parseResponse(second.content)
  }

  if (!parsed) {
    throw new ApiError(502, 'AI_FAILED', 'The AI response could not be read. Please try again in a few minutes.')
  }

  const pages = parsePages(params.contractText)
  return {
    terms: normalizeExtraction(parsed, params.requested, pages, params.pageCount),
    detectedType: toDetectedType(parsed.detected_type),
    promptVersion: EXTRACT_PROMPT_VERSION,
    tokensIn,
    tokensOut,
  }
}
