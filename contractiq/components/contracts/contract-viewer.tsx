'use client'

import { Fragment, useEffect, useRef, useState } from 'react'
import { ExternalLink, FileText, FileType2 } from 'lucide-react'
import { Banner } from '@/components/ui/banner'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils/cn'
import type { ApiError, ParsedPage, ViewerTarget } from '@/types'

type Props = {
  contractId: string
  hasPdf: boolean
  pages: ParsedPage[]
  target: ViewerTarget | null
}

type Mode = 'pdf' | 'text'

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// Splits page text around the source sentence so it can be highlighted, tolerating whitespace differences.
function splitAroundSentence(text: string, sentence: string | null | undefined) {
  if (!sentence || sentence.length > 1000) return null
  const words = sentence.trim().split(/\s+/).map(escapeRegExp)
  if (words.length === 0) return null
  const match = new RegExp(words.join('\\s+'), 'i').exec(text)
  if (!match) return null
  return { before: text.slice(0, match.index), hit: match[0], after: text.slice(match.index + match[0].length) }
}

export function ContractViewer({ contractId, hasPdf, pages, target }: Props) {
  const [mode, setMode] = useState<Mode>(hasPdf ? 'pdf' : 'text')
  const [url, setUrl] = useState<string | null>(null)
  const [urlLoading, setUrlLoading] = useState(hasPdf)
  const [urlError, setUrlError] = useState<string | null>(null)
  const textRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!hasPdf) return
    let cancelled = false
    async function loadUrl() {
      try {
        const response = await fetch(`/api/contracts/${contractId}/pdf-url`)
        const json = (await response.json().catch(() => null)) as ApiError | { url: string } | null
        if (cancelled) return
        if (!response.ok || !json || 'error' in json) {
          setUrlError(json && 'error' in json ? json.error.message : 'The original PDF could not be loaded.')
          setMode('text')
          return
        }
        setUrl(json.url)
      } catch {
        if (!cancelled) {
          setUrlError('The original PDF could not be loaded.')
          setMode('text')
        }
      } finally {
        if (!cancelled) setUrlLoading(false)
      }
    }
    void loadUrl()
    return () => {
      cancelled = true
    }
  }, [contractId, hasPdf])

  // Both views react to the same navigation target (page chips, "Why?" and chat citations).
  useEffect(() => {
    if (!target) return
    if (mode !== 'text') return
    const container = textRef.current
    const section = container?.querySelector<HTMLElement>(`#page-${target.page}`)
    if (!container || !section) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    container.scrollTo({ top: section.offsetTop - 8, behavior: reduced ? 'auto' : 'smooth' })
  }, [target, mode])

  const pdfAvailable = hasPdf && url !== null

  return (
    <section aria-label="Contract" className="flex h-full min-h-0 flex-col overflow-hidden rounded-card border border-line bg-surface-card">
      <div className="flex items-center justify-between gap-2 border-b border-line px-3 py-2">
        <div role="group" aria-label="View mode" className="flex gap-1">
          {(
            [
              { key: 'pdf', label: 'PDF', Icon: FileType2, disabled: !pdfAvailable },
              { key: 'text', label: 'Text', Icon: FileText, disabled: false },
            ] as const
          ).map(({ key, label, Icon, disabled }) => (
            <button
              key={key}
              type="button"
              disabled={disabled}
              aria-pressed={mode === key}
              onClick={() => setMode(key)}
              className={cn(
                'inline-flex h-8 items-center gap-2 rounded-button px-3 text-body-sm transition-colors duration-fast',
                mode === key ? 'bg-brand-subtle text-brand-text' : 'text-content-secondary hover:bg-surface-subtle',
                'disabled:cursor-not-allowed disabled:text-content-disabled disabled:hover:bg-transparent'
              )}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
        {pdfAvailable ? (
          <a
            href={url ?? undefined}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-body-sm text-brand hover:underline"
          >
            Open in new tab
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
        ) : null}
      </div>

      {urlError || !hasPdf ? (
        <div className="border-b border-line p-3">
          <Banner tone="info">
            {urlError ?? 'The original PDF is not available, so the extracted text is shown instead.'}
          </Banner>
        </div>
      ) : null}

      <div className="relative min-h-0 flex-1 bg-surface-subtle">
        {mode === 'pdf' ? (
          urlLoading ? (
            <div className="p-4">
              <Skeleton className="h-96 w-full" />
            </div>
          ) : url ? (
            // PDF viewers ignore a #page change on a loaded document, so each navigation remounts the frame.
            <iframe
              key={target?.nonce ?? 0}
              title="Contract PDF"
              src={`${url}#page=${target?.page ?? 1}`}
              className="h-full w-full border-0 bg-surface-card"
            />
          ) : null
        ) : (
          <div ref={textRef} className="absolute inset-0 overflow-y-auto p-4" tabIndex={0} aria-label="Contract text">
            {pages.length === 0 ? (
              <p className="text-body-sm text-content-secondary">No text is available for this contract.</p>
            ) : (
              <div className="mx-auto flex max-w-3xl flex-col gap-4">
                {pages.map((page) => {
                  const highlighted =
                    target && target.page === page.page ? splitAroundSentence(page.text, target.sentence) : null
                  return (
                    <article
                      key={page.page}
                      id={`page-${page.page}`}
                      aria-label={`Page ${page.page}`}
                      className={cn(
                        'rounded-card border bg-surface-card p-4',
                        target?.page === page.page ? 'border-brand' : 'border-line'
                      )}
                    >
                      <h3 className="mb-2 text-body-sm font-medium text-content-secondary">Page {page.page}</h3>
                      <p className="whitespace-pre-wrap break-words text-body-lg font-normal text-content-primary">
                        {highlighted ? (
                          <Fragment>
                            {highlighted.before}
                            <mark className="rounded-badge bg-warning-subtle px-0.5 text-content-primary outline outline-1 outline-warning">
                              {highlighted.hit}
                            </mark>
                            {highlighted.after}
                          </Fragment>
                        ) : (
                          page.text
                        )}
                      </p>
                    </article>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
