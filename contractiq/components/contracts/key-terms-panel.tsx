'use client'

import { useMemo, useState } from 'react'
import { AlertTriangle, ChevronDown, FileSearch, Pencil, RotateCcw } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Banner } from '@/components/ui/banner'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { Textarea } from '@/components/ui/input'
import { ConfidenceBadge } from '@/components/contracts/confidence-badge'
import { LOW_CONFIDENCE_MESSAGE, confidenceBand } from '@/lib/utils/confidence'
import { effectiveValue } from '@/lib/utils/format'
import { MAX_EDIT_VALUE } from '@/lib/constants'
import { cn } from '@/lib/utils/cn'
import type { ApiError, KeyTerm } from '@/types'

type Filter = 'all' | 'review' | 'edited' | 'custom'

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'review', label: 'Needs review' },
  { key: 'edited', label: 'Edited' },
  { key: 'custom', label: 'Custom' },
]

type Props = {
  terms: KeyTerm[]
  onTermChange: (term: KeyTerm) => void
  onNavigate: (page: number, sentence?: string | null) => void
}

export function KeyTermsPanel({ terms, onTermChange, onNavigate }: Props) {
  const [filter, setFilter] = useState<Filter>('all')

  const lowCount = terms.filter((term) => confidenceBand(term.confidence_score) === 'low' && effectiveValue(term)).length

  const visible = useMemo(
    () =>
      terms.filter((term) => {
        if (filter === 'review') return confidenceBand(term.confidence_score) === 'low'
        if (filter === 'edited') return term.is_edited
        if (filter === 'custom') return term.is_custom
        return true
      }),
    [terms, filter]
  )

  if (terms.length === 0) {
    return (
      <EmptyState
        icon={<FileSearch className="h-8 w-8" aria-hidden="true" />}
        title="No terms were found"
        description="Try verifying the contract directly in the viewer, or re-run the analysis."
      />
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {lowCount > 0 ? (
        <Banner tone="warning">
          {lowCount} {lowCount === 1 ? 'term needs' : 'terms need'} verification. Check them against the document.
        </Banner>
      ) : null}

      <div role="group" aria-label="Filter terms" className="flex flex-wrap gap-2">
        {FILTERS.map((item) => (
          <button
            key={item.key}
            type="button"
            aria-pressed={filter === item.key}
            onClick={() => setFilter(item.key)}
            className={cn(
              'rounded-button border px-3 py-1 text-body-sm transition-colors duration-fast',
              filter === item.key
                ? 'border-brand bg-brand-subtle text-brand-text'
                : 'border-line bg-surface-card text-content-secondary hover:bg-surface-subtle'
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <p className="rounded-card border border-line bg-surface-card p-4 text-body-sm text-content-secondary">
          No terms match this filter.
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-surface-subtle rounded-card border border-line bg-surface-card">
          {visible.map((term) => (
            <KeyTermRow key={term.id} term={term} onChange={onTermChange} onNavigate={onNavigate} />
          ))}
        </ul>
      )}
    </div>
  )
}

function KeyTermRow({
  term,
  onChange,
  onNavigate,
}: {
  term: KeyTerm
  onChange: (term: KeyTerm) => void
  onNavigate: (page: number, sentence?: string | null) => void
}) {
  const value = effectiveValue(term)
  const low = confidenceBand(term.confidence_score) === 'low'
  const [whyOpen, setWhyOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save(body: { value: string } | { revert: true }) {
    setSaving(true)
    setError(null)
    try {
      const response = await fetch(`/api/key-terms/${term.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const json = (await response.json().catch(() => null)) as ApiError | KeyTerm | null
      if (!response.ok || !json || 'error' in json) {
        setError(json && 'error' in json ? json.error.message : 'We could not save your change.')
        return
      }
      onChange(json)
      setEditing(false)
    } catch {
      setError('We could not reach the server. Check your connection and try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <li className="flex flex-col gap-2 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-body-lg text-content-primary">{term.term_name}</h3>
        {term.is_custom ? <Badge tone="brand">Custom</Badge> : null}
        {term.is_edited ? <Badge tone="neutral">Edited</Badge> : null}
        <span className="ml-auto flex items-center gap-2">
          <ConfidenceBadge score={term.confidence_score} />
        </span>
      </div>

      {editing ? (
        <div className="flex flex-col gap-2">
          <Textarea
            autoFocus
            value={draft}
            maxLength={MAX_EDIT_VALUE}
            rows={3}
            aria-label={`Edit value for ${term.term_name}`}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setEditing(false)
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault()
                if (draft.trim()) void save({ value: draft })
              }
            }}
          />
          {error ? <Banner tone="danger">{error}</Banner> : null}
          <div className="flex gap-2">
            <Button size="sm" loading={saving} disabled={!draft.trim()} onClick={() => save({ value: draft })}>
              Save
            </Button>
            <Button size="sm" variant="secondary" disabled={saving} onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex items-start gap-2">
          <p
            className={cn(
              'min-w-0 flex-1 whitespace-pre-wrap break-words text-body-lg',
              value ? 'text-content-primary' : 'text-content-secondary'
            )}
          >
            {value ?? 'Not found in document'}
          </p>
          <Button
            size="sm"
            variant="ghost"
            aria-label={`Edit ${term.term_name}`}
            onClick={() => {
              setDraft(value ?? '')
              setError(null)
              setEditing(true)
            }}
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      )}

      {low && value ? (
        <p className="flex items-start gap-2 text-body-sm text-danger-text">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {LOW_CONFIDENCE_MESSAGE}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-3 text-body-sm">
        {term.page_number ? (
          <button
            type="button"
            onClick={() => onNavigate(term.page_number as number, term.source_sentence)}
            className="rounded-badge border border-line px-2 py-0.5 tabular-nums text-brand hover:bg-brand-subtle"
          >
            Page {term.page_number}
          </button>
        ) : (
          <span className="text-content-secondary" title="The page could not be determined">
            Page unknown
          </span>
        )}
        {term.source_sentence ? (
          <button
            type="button"
            aria-expanded={whyOpen}
            onClick={() => setWhyOpen((open) => !open)}
            className="inline-flex items-center gap-1 text-content-secondary hover:text-content-primary"
          >
            Why?
            <ChevronDown className={cn('h-3 w-3 transition-transform duration-fast', whyOpen && 'rotate-180')} aria-hidden="true" />
          </button>
        ) : null}
        {term.is_edited ? (
          <button
            type="button"
            disabled={saving}
            onClick={() => save({ revert: true })}
            className="inline-flex items-center gap-1 text-content-secondary hover:text-content-primary"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            Revert to AI value
          </button>
        ) : null}
      </div>

      {whyOpen && term.source_sentence ? (
        <blockquote className="rounded-button border-l-2 border-brand-border bg-surface-page p-3 text-body-sm text-content-secondary">
          {term.source_sentence}
        </blockquote>
      ) : null}
      {!editing && error ? <Banner tone="danger">{error}</Banner> : null}
    </li>
  )
}
