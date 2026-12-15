'use client'

import { Fragment, useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { AlertCircle, Loader2, MessageSquare, Send } from 'lucide-react'
import { Banner } from '@/components/ui/banner'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { MAX_CHAT_INPUT, MAX_CHAT_MESSAGES } from '@/lib/constants'
import { formatTime } from '@/lib/utils/format'
import { cn } from '@/lib/utils/cn'
import type { ApiError, ChatMessage } from '@/types'

type LocalMessage = ChatMessage & { status?: 'failed' }

const SUGGESTIONS = [
  'Is there an auto-renewal clause?',
  'What happens if I breach this agreement?',
  'Who pays for what, and when?',
]

const CITATION_SPLIT = /(\[Page \d+\])/g

function MessageText({ content, onCite }: { content: string; onCite: (page: number) => void }) {
  return (
    <p className="whitespace-pre-wrap break-words text-body-lg font-normal">
      {content.split(CITATION_SPLIT).map((part, index) => {
        const match = /^\[Page (\d+)\]$/.exec(part)
        if (!match) return <Fragment key={index}>{part}</Fragment>
        return (
          <button
            key={index}
            type="button"
            onClick={() => onCite(Number(match[1]))}
            className="mx-0.5 rounded-badge border border-brand-border bg-brand-subtle px-1.5 text-body-sm text-brand-text hover:bg-brand-border/30"
            aria-label={`Go to page ${match[1]}`}
          >
            Source: Page {match[1]}
          </button>
        )
      })}
    </p>
  )
}

export function ChatPanel({ contractId, onCite }: { contractId: string; onCite: (page: number) => void }) {
  const [messages, setMessages] = useState<LocalMessage[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  const listRef = useRef<HTMLDivElement>(null)

  const loadHistory = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const response = await fetch(`/api/chat/${contractId}`)
      const json = (await response.json().catch(() => null)) as
        | ApiError
        | { messages: ChatMessage[] }
        | null
      if (!response.ok || !json || 'error' in json) {
        setLoadError(json && 'error' in json ? json.error.message : 'We could not load the conversation.')
        return
      }
      setMessages(json.messages)
    } catch {
      setLoadError('We could not load the conversation. Check your connection and try again.')
    } finally {
      setLoading(false)
    }
  }, [contractId])

  useEffect(() => {
    void loadHistory()
  }, [loadHistory])

  useEffect(() => {
    const list = listRef.current
    if (list) list.scrollTop = list.scrollHeight
  }, [messages, sending])

  const limitReached = messages.filter((message) => message.status !== 'failed').length >= MAX_CHAT_MESSAGES

  async function send(text: string, retryId?: string) {
    const trimmed = text.trim()
    if (!trimmed || sending || limitReached) return

    const tempId = retryId ?? `temp-${Date.now()}`
    setSendError(null)
    setSending(true)
    setInput('')
    setMessages((current) => [
      ...current.filter((message) => message.id !== tempId),
      { id: tempId, role: 'user', content: trimmed, cited_pages: [], created_at: new Date().toISOString() },
    ])

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contract_id: contractId, message: trimmed }),
      })
      const json = (await response.json().catch(() => null)) as
        | ApiError
        | { user_message: ChatMessage; assistant_message: ChatMessage }
        | null
      if (!response.ok || !json || 'error' in json) {
        setSendError(json && 'error' in json ? json.error.message : 'The message could not be sent.')
        setMessages((current) =>
          current.map((message) => (message.id === tempId ? { ...message, status: 'failed' } : message))
        )
        return
      }
      setMessages((current) => [
        ...current.filter((message) => message.id !== tempId),
        json.user_message,
        json.assistant_message,
      ])
    } catch {
      setSendError('We could not reach the server. Check your connection and try again.')
      setMessages((current) =>
        current.map((message) => (message.id === tempId ? { ...message, status: 'failed' } : message))
      )
    } finally {
      setSending(false)
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    void send(input)
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div
        ref={listRef}
        role="log"
        aria-live="polite"
        aria-label="Conversation"
        className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4"
      >
        {loading ? (
          <div className="flex flex-col gap-3" aria-busy="true">
            <Skeleton className="h-12 w-2/3" />
            <Skeleton className="ml-auto h-10 w-1/2" />
          </div>
        ) : loadError ? (
          <Banner
            tone="danger"
            action={
              <Button size="sm" variant="secondary" onClick={() => void loadHistory()}>
                Retry
              </Button>
            }
          >
            {loadError}
          </Banner>
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-8 text-center">
            <MessageSquare className="h-8 w-8 text-content-secondary" aria-hidden="true" />
            <h3 className="text-body-lg text-content-primary">Ask about this contract</h3>
            <p className="max-w-sm text-body-sm text-content-secondary">
              Answers come only from your document and cite the page they are based on.
            </p>
            <div className="flex w-full max-w-sm flex-col gap-2">
              {SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  disabled={sending}
                  onClick={() => void send(suggestion)}
                  className="rounded-button border border-line bg-surface-card px-3 py-2 text-left text-body-sm text-content-primary transition-colors duration-fast hover:bg-surface-subtle disabled:cursor-not-allowed disabled:text-content-disabled"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((message) => (
            <div key={message.id} className={cn('flex flex-col gap-1', message.role === 'user' ? 'items-end' : 'items-start')}>
              <div
                className={cn(
                  'max-w-[90%] rounded-card px-3 py-2',
                  message.role === 'user'
                    ? 'bg-brand-subtle text-content-primary'
                    : 'border border-line bg-surface-card text-content-primary',
                  message.status === 'failed' && 'border border-danger-border bg-danger-subtle'
                )}
              >
                <MessageText content={message.content} onCite={onCite} />
              </div>
              {message.status === 'failed' ? (
                <div className="flex items-center gap-2 text-body-sm text-danger-text">
                  <AlertCircle className="h-4 w-4" aria-hidden="true" />
                  Not sent.
                  <button
                    type="button"
                    className="underline hover:no-underline"
                    onClick={() => void send(message.content, message.id)}
                  >
                    Retry
                  </button>
                </div>
              ) : (
                <span className="text-body-sm tabular-nums text-content-secondary">{formatTime(message.created_at)}</span>
              )}
            </div>
          ))
        )}
        {sending ? (
          <div className="flex items-center gap-2 text-body-sm text-content-secondary" role="status">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Searching the contract…
          </div>
        ) : null}
      </div>

      <div className="flex flex-col gap-2 border-t border-line p-3">
        {sendError ? <Banner tone="danger">{sendError}</Banner> : null}
        {limitReached ? <Banner tone="warning">This chat has reached its message limit.</Banner> : null}
        <form onSubmit={onSubmit} className="flex items-end gap-2">
          <div className="flex-1">
            <Textarea
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault()
                  void send(input)
                }
              }}
              rows={2}
              maxLength={MAX_CHAT_INPUT}
              placeholder="Ask a question about this contract"
              aria-label="Your question"
              disabled={sending || limitReached}
            />
            <p className="mt-1 flex justify-between text-body-sm text-content-secondary">
              <span>Enter to send · Shift+Enter for a new line</span>
              <span className="tabular-nums">
                {input.length}/{MAX_CHAT_INPUT}
              </span>
            </p>
          </div>
          <Button type="submit" loading={sending} disabled={!input.trim() || limitReached} aria-label="Send message">
            <Send className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Send</span>
          </Button>
        </form>
      </div>
    </div>
  )
}
