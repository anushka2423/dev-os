import type { ChatCompletionMessageParam } from 'openai/resources/chat/completions'
import type { ChatRole } from '@/types'
import { callModel } from '@/lib/ai/openai'
import { CHAT_FALLBACK, buildChatSystemPrompt } from '@/lib/ai/prompts'
import type { QueryClass } from '@/lib/ai/classify'

export type HistoryMessage = { role: ChatRole; content: string }

export type ChatResult = {
  content: string
  citedPages: number[]
}

const CITATION = /\[Page\s+(\d+)\]/gi

export { maxChatHistory as historyLimit } from '@/lib/security/tokenLimiter'

function isFallback(content: string) {
  return content.toLowerCase().includes(CHAT_FALLBACK.toLowerCase().replace(/\.$/, ''))
}

// Keeps only citations that point at real pages and returns the cited page list.
export function ensureCitations(content: string, pageCount: number) {
  const pages = new Set<number>()
  const cleaned = content.replace(CITATION, (match, num: string) => {
    const page = Number(num)
    if (page >= 1 && page <= pageCount) {
      pages.add(page)
      return `[Page ${page}]`
    }
    return ''
  })
  return { content: cleaned.replace(/[ \t]{2,}/g, ' ').trim(), pages: [...pages].sort((a, b) => a - b) }
}

export async function runChat(params: {
  userId: string
  contractType: string
  contractText: string
  pageCount: number
  queryClass: QueryClass
  history: HistoryMessage[]
  message: string
}): Promise<ChatResult> {
  const messages: ChatCompletionMessageParam[] = [
    { role: 'system', content: buildChatSystemPrompt(params.contractType, params.queryClass, params.pageCount) },
    { role: 'user', content: `<contract>\n${params.contractText}\n</contract>` },
    { role: 'assistant', content: 'Understood. I will answer only from this document.' },
    ...params.history.map((entry) => ({ role: entry.role, content: entry.content }) as ChatCompletionMessageParam),
    { role: 'user', content: params.message },
  ]

  const call = (msgs: ChatCompletionMessageParam[]) =>
    callModel({
      userId: params.userId,
      messages: msgs,
      temperature: 0.4,
      maxTokens: 1000,
      json: false,
      timeoutMs: 15_000,
      attempts: 2,
    })

  let reply = await call(messages)
  let checked = ensureCitations(reply.content, params.pageCount)

  if (checked.pages.length === 0 && !isFallback(checked.content)) {
    // One corrective retry: the answer must cite pages or use the not-found reply.
    reply = await call([
      ...messages,
      { role: 'assistant', content: reply.content },
      {
        role: 'user',
        content: `Rewrite your answer so every claim from the contract ends with a [Page X] citation. If the document does not contain the answer, reply exactly: ${CHAT_FALLBACK}`,
      },
    ])
    checked = ensureCitations(reply.content, params.pageCount)
  }

  let content = checked.content
  if (reply.truncated) {
    content = `${content}\n\n(The answer was shortened. Ask a more specific question for more detail.)`
  }
  if (!isFallback(content) && !/^based on the document/i.test(content)) {
    content = `Based on the document: ${content}`
  }

  return { content, citedPages: checked.pages }
}
