import { ApiError } from '@/lib/http/api'
import { FoundryConfigError, FoundryError, callFoundryAgent } from '@/lib/azure'

export type AiUsage = { tokensIn: number; tokensOut: number }
export type AiResult = {
  /** Raw agent text (used for JSON extraction). */
  content: string
  /** The answer proper (unwrapped from {"response", ...} when the agent returns that shape). */
  response: string
  citation: unknown[]
  reasoning: string
  usage: AiUsage
}

// One agent call. Failures surface the real Foundry status and body; contract text is never logged.
export async function callModel(options: { text: string; timeoutMs: number }): Promise<AiResult> {
  try {
    const answer = await callFoundryAgent(options.text, { timeoutMs: options.timeoutMs })
    if (!answer.response) {
      throw new ApiError(502, 'AI_FAILED', "Couldn't reach the Foundry agent. It returned an empty answer.")
    }
    return {
      content: answer.text,
      response: answer.response,
      citation: answer.citation,
      reasoning: answer.reasoning,
      usage: { tokensIn: answer.tokensIn, tokensOut: answer.tokensOut },
    }
  } catch (error) {
    if (error instanceof ApiError) throw error
    if (error instanceof FoundryConfigError) {
      throw new ApiError(503, 'AI_UNAVAILABLE', 'The AI service is not configured. Please try again later.')
    }
    if (error instanceof FoundryError) {
      console.error('Foundry call failed', error.status)
      const detail = error.body ? ` ${error.body}` : ''
      throw new ApiError(502, 'AI_FAILED', `Couldn't reach the Foundry agent. Foundry returned HTTP ${error.status}.${detail}`)
    }
    console.error('Foundry call failed', error instanceof Error ? error.name : 'unknown')
    throw new ApiError(502, 'AI_FAILED', "Couldn't reach the Foundry agent. The request failed or timed out.")
  }
}
