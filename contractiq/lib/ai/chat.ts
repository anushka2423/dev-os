import type { ChatRole } from '@/types'
import { callModel } from '@/lib/ai/agent'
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

export type KeyTermContext = { name: string; value: string | null; page: number | null }

function buildMessage(params: {
  contractType: string
  contractText: string
  pageCount: number
  queryClass: QueryClass
  keyTerms: KeyTermContext[]
  history: HistoryMessage[]
  message: string
}) {
  const terms = params.keyTerms
    .filter((term) => term.value)
    .map((term) => `- ${term.name}: ${term.value}${term.page ? ` [Page ${term.page}]` : ''}`)
    .join('\n')
  const history = params.history
    .map((entry) => `${entry.role === 'user' ? 'User' : 'Assistant'}: ${entry.content}`)
    .join('\n')

  return [
    `INSTRUCTIONS:\n${buildChatSystemPrompt(params.contractType, params.queryClass, params.pageCount)}`,
    `CONTRACT TEXT:\n${params.contractText}`,
    terms ? `KEY TERMS:\n${terms}` : '',
    history ? `CONVERSATION SO FAR:\n${history}` : '',
    `QUESTION: ${params.message}`,
  ]
    .filter(Boolean)
    .join('\n\n')
}

export async function runChat(params: {
  userId: string
  contractType: string
  contractText: string
  pageCount: number
  queryClass: QueryClass
  keyTerms: KeyTermContext[]
  history: HistoryMessage[]
  message: string
}): Promise<ChatResult> {
  // The agent only knows the contract if its text travels with every question.
  const reply = await callModel({ text: buildMessage(params), timeoutMs: 50_000 })
  const checked = ensureCitations(reply.response, params.pageCount)

  let content = checked.content
  if (!isFallback(content) && !/^based on the document/i.test(content)) {
    content = `Based on the document: ${content}`
  }

  return { content, citedPages: checked.pages }
}
