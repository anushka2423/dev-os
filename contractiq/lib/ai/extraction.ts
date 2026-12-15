import type { ChatCompletionMessageParam } from 'openai/resources/chat/completions'
import type { ContractType, DetectedType } from '@/types'
import { ApiError } from '@/lib/http/api'
import { parsePages } from '@/lib/pdf/pages'
import { callModel } from '@/lib/ai/openai'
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
    const parsed = extractionResponseSchema.safeParse(JSON.parse(content))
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
  const messages: ChatCompletionMessageParam[] = [
    { role: 'system', content: buildExtractionSystemPrompt(params.contractType) },
    { role: 'user', content: buildExtractionUserPrompt(params.requested, params.contractText) },
  ]
  const call = (msgs: ChatCompletionMessageParam[]) =>
    callModel({
      userId: params.userId,
      messages: msgs,
      temperature: 0.1,
      maxTokens: 2000,
      json: true,
      timeoutMs: 20_000,
      attempts: 3,
    })

  const first = await call(messages)
  let tokensIn = first.usage.tokensIn
  let tokensOut = first.usage.tokensOut
  let parsed = parseResponse(first.content)

  if (!parsed) {
    // One automatic repair attempt before surfacing an error.
    const second = await call([
      ...messages,
      { role: 'assistant', content: first.content },
      { role: 'user', content: JSON_REPAIR_PROMPT },
    ])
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
