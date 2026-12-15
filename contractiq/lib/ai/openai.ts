import { createHash } from 'node:crypto'
import OpenAI from 'openai'
import type { ChatCompletionMessageParam } from 'openai/resources/chat/completions'
import { ApiError } from '@/lib/http/api'

const MODEL = 'gpt-4o'

export type AiUsage = { tokensIn: number; tokensOut: number }
export type AiResult = { content: string; usage: AiUsage; truncated: boolean }

type CallOptions = {
  userId: string
  messages: ChatCompletionMessageParam[]
  temperature: number
  maxTokens: number
  json: boolean
  timeoutMs: number
  attempts: number
}

let cachedClient: OpenAI | null = null

function getClient() {
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) {
    throw new ApiError(503, 'AI_UNAVAILABLE', 'The AI service is not configured. Please try again later.')
  }
  if (!cachedClient) {
    cachedClient = new OpenAI({ apiKey, maxRetries: 0 })
  }
  return cachedClient
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function isRetryable(error: unknown) {
  if (error instanceof OpenAI.APIError) {
    return error.status === undefined || error.status === 429 || error.status >= 500
  }
  return true
}

// One model call with timeout, exponential backoff and no contract text in logs.
export async function callModel(options: CallOptions): Promise<AiResult> {
  const client = getClient()
  const user = createHash('sha256').update(options.userId).digest('hex')
  let lastError: unknown

  for (let attempt = 0; attempt < options.attempts; attempt++) {
    try {
      const completion = await client.chat.completions.create(
        {
          model: MODEL,
          messages: options.messages,
          temperature: options.temperature,
          max_tokens: options.maxTokens,
          user,
          ...(options.json ? { response_format: { type: 'json_object' as const } } : {}),
        },
        { timeout: options.timeoutMs }
      )
      const choice = completion.choices[0]
      return {
        content: choice?.message?.content ?? '',
        usage: {
          tokensIn: completion.usage?.prompt_tokens ?? 0,
          tokensOut: completion.usage?.completion_tokens ?? 0,
        },
        truncated: choice?.finish_reason === 'length',
      }
    } catch (error) {
      lastError = error
      if (!isRetryable(error) || attempt === options.attempts - 1) break
      await sleep(1000 * 2 ** attempt)
    }
  }

  console.error('OpenAI call failed', lastError instanceof Error ? lastError.name : 'unknown')
  throw new ApiError(502, 'AI_FAILED', 'The AI service could not complete this request. Please try again in a few minutes.')
}
