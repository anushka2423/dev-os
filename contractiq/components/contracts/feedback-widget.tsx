'use client'

import { useState } from 'react'
import { ThumbsDown, ThumbsUp } from 'lucide-react'
import { Banner } from '@/components/ui/banner'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/input'
import { MAX_FEEDBACK_COMMENT } from '@/lib/constants'
import { cn } from '@/lib/utils/cn'
import type { ApiError, Feedback } from '@/types'

export function FeedbackWidget({ contractId, initial }: { contractId: string; initial: Feedback | null }) {
  const [rating, setRating] = useState<Feedback['rating'] | null>(initial?.rating ?? null)
  const [comment, setComment] = useState(initial?.comment ?? '')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(initial !== null)
  const [error, setError] = useState<string | null>(null)

  async function submit() {
    if (!rating) return
    setSaving(true)
    setError(null)
    try {
      const response = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contract_id: contractId, rating, ...(comment.trim() ? { comment: comment.trim() } : {}) }),
      })
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as ApiError | null
        setError(body?.error.message ?? 'We could not save your feedback. Please try again.')
        return
      }
      setSaved(true)
    } catch {
      setError('We could not reach the server. Your feedback is still here, try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section aria-label="Feedback" className="flex flex-col gap-3 rounded-card border border-line bg-surface-card p-4">
      <h3 className="text-body-lg text-content-primary">Were the extracted terms accurate?</h3>
      <div role="group" aria-label="Rating" className="flex gap-2">
        {(
          [
            { value: 'up', label: 'Yes, accurate', Icon: ThumbsUp },
            { value: 'down', label: 'Needs work', Icon: ThumbsDown },
          ] as const
        ).map(({ value, label, Icon }) => (
          <button
            key={value}
            type="button"
            aria-pressed={rating === value}
            onClick={() => {
              setRating(value)
              setSaved(false)
            }}
            className={cn(
              'inline-flex h-8 items-center gap-2 rounded-button border px-3 text-body-sm transition-colors duration-fast',
              rating === value
                ? 'border-brand bg-brand-subtle text-brand-text'
                : 'border-line bg-surface-card text-content-secondary hover:bg-surface-subtle'
            )}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>

      {rating ? (
        <>
          <Textarea
            value={comment}
            onChange={(event) => {
              setComment(event.target.value)
              setSaved(false)
            }}
            rows={2}
            maxLength={MAX_FEEDBACK_COMMENT}
            placeholder="Anything we should know? (optional)"
            aria-label="Feedback comment"
          />
          <div className="flex items-center gap-3">
            <Button size="sm" loading={saving} disabled={saved} onClick={submit}>
              {saved ? 'Submitted' : 'Submit feedback'}
            </Button>
            <span className="text-body-sm tabular-nums text-content-secondary">
              {comment.length}/{MAX_FEEDBACK_COMMENT}
            </span>
          </div>
        </>
      ) : null}

      {saved ? (
        <p role="status" className="text-body-sm text-success-text">
          Thanks for your feedback.
        </p>
      ) : null}
      {error ? <Banner tone="danger">{error}</Banner> : null}
    </section>
  )
}
