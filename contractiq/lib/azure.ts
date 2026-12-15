// Azure AI Foundry agent client: one plain HTTP POST to the agent endpoint, `api-key` header only.
// Server-side only. The endpoint already routes to the agent (its own model and system prompt live
// in Foundry), so the body carries `input` and nothing else.

const API_VERSION = '2025-05-15-preview'

export type FoundryAnswer = {
  /** Raw text returned by the agent (before any JSON unwrapping). */
  text: string
  /** The answer proper: `response` if the agent replied with {"response","citation","reasoning"}, else the text. */
  response: string
  citation: unknown[]
  reasoning: string
  tokensIn: number
  tokensOut: number
}

export class FoundryError extends Error {
  constructor(
    public status: number,
    public body: string
  ) {
    super(`Foundry returned HTTP ${status}`)
    this.name = 'FoundryError'
  }
}

export class FoundryConfigError extends Error {
  constructor() {
    super('Azure AI Foundry is not configured')
    this.name = 'FoundryConfigError'
  }
}

// {AZURE_PROJECT_ENDPOINT}/agents/{AZURE_AGENT_NAME}/endpoint/protocols/openai/responses?api-version=...
function buildUrl(projectEndpoint: string, agentName: string) {
  const project = projectEndpoint.trim().replace(/\/+$/, '')
  return `${project}/agents/${encodeURIComponent(agentName.trim())}/endpoint/protocols/openai/responses?api-version=${API_VERSION}`
}

function stripFences(text: string) {
  const match = /^\s*```(?:json)?\s*([\s\S]*?)\s*```\s*$/i.exec(text)
  return match ? match[1] : text.trim()
}

type OutputItem = { type?: string; content?: { type?: string; text?: string }[] }

function readText(data: { output_text?: unknown; output?: OutputItem[] }) {
  if (typeof data.output_text === 'string' && data.output_text) return data.output_text
  const parts: string[] = []
  for (const item of data.output ?? []) {
    if (item.type !== 'message') continue
    for (const part of item.content ?? []) {
      if (part.type === 'output_text' && typeof part.text === 'string') parts.push(part.text)
    }
  }
  return parts.join('\n')
}

function interpret(text: string) {
  try {
    const parsed: unknown = JSON.parse(stripFences(text))
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && 'response' in parsed) {
      const obj = parsed as { response?: unknown; citation?: unknown; reasoning?: unknown }
      const response = typeof obj.response === 'string' ? obj.response : JSON.stringify(obj.response ?? '')
      return {
        response,
        citation: Array.isArray(obj.citation) ? obj.citation : [],
        reasoning: typeof obj.reasoning === 'string' ? obj.reasoning : '',
      }
    }
  } catch {
    // Plain text answer.
  }
  return { response: text.trim(), citation: [] as unknown[], reasoning: '' }
}

export async function callFoundryAgent(text: string, options: { timeoutMs?: number } = {}): Promise<FoundryAnswer> {
  const projectEndpoint = process.env.AZURE_PROJECT_ENDPOINT
  const agentName = process.env.AZURE_AGENT_NAME
  const apiKey = process.env.AZURE_API_KEY
  if (!projectEndpoint || !agentName || !apiKey) throw new FoundryConfigError()

  const res = await fetch(buildUrl(projectEndpoint, agentName), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'api-key': apiKey },
    body: JSON.stringify({ input: [{ role: 'user', content: text }] }),
    signal: AbortSignal.timeout(options.timeoutMs ?? 55_000),
    cache: 'no-store',
  })

  if (!res.ok) {
    const body = (await res.text().catch(() => '')).slice(0, 500)
    throw new FoundryError(res.status, body)
  }

  const data = (await res.json()) as {
    output_text?: unknown
    output?: OutputItem[]
    usage?: { input_tokens?: number; output_tokens?: number }
  }
  const raw = readText(data)
  return {
    text: raw,
    ...interpret(raw),
    tokensIn: data.usage?.input_tokens ?? 0,
    tokensOut: data.usage?.output_tokens ?? 0,
  }
}
