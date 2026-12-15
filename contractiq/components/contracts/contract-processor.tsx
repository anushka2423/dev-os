'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Check, Loader2, Plus, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Banner } from '@/components/ui/banner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { STANDARD_TERMS, isStandardTermName } from '@/lib/ai/term-library'
import { MAX_CUSTOM_TERMS } from '@/lib/constants'
import { customTermSchema } from '@/lib/validation/schemas'
import { cn } from '@/lib/utils/cn'
import type { ApiError, ContractStatus, ContractType } from '@/types'

type Props = {
  contractId: string
  contractType: ContractType
  status: ContractStatus
  errorMessage: string | null
}

const STEPS = ['Reading your document', 'Analysing with AI', 'Compiling results']

export function ContractProcessor({ contractId, contractType, status, errorMessage }: Props) {
  const router = useRouter()
  const [customTerms, setCustomTerms] = useState<string[]>([])
  const [draft, setDraft] = useState('')
  const [termError, setTermError] = useState<string | null>(null)
  const [step, setStep] = useState(0)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState<string | null>(status === 'error' ? errorMessage : null)

  const atLimit = customTerms.length >= MAX_CUSTOM_TERMS

  function addTerm(event: FormEvent) {
    event.preventDefault()
    const parsed = customTermSchema.safeParse(draft)
    if (!parsed.success) {
      setTermError(parsed.error.issues[0]?.message ?? 'Enter a valid term')
      return
    }
    const term = parsed.data
    if (isStandardTermName(term)) {
      setTermError('Already included as a standard term')
      return
    }
    if (customTerms.some((existing) => existing.toLowerCase() === term.toLowerCase())) {
      setTermError('You already added this term')
      return
    }
    setCustomTerms((current) => [...current, term])
    setDraft('')
    setTermError(null)
  }

  async function process() {
    setRunning(true)
    setError(null)
    setStep(1)
    try {
      const response = await fetch(`/api/contracts/${contractId}/process`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ custom_terms: customTerms }),
      })
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as ApiError | null
        setError(body?.error.message ?? 'We could not analyse this contract. Please try again.')
        setRunning(false)
        setStep(0)
        return
      }
      setStep(2)
      // Brief pause so the final step is readable before the results replace this panel.
      await new Promise((resolve) => setTimeout(resolve, 500))
      router.refresh()
    } catch {
      setError('We could not reach the server. Check your connection and try again.')
      setRunning(false)
      setStep(0)
    }
  }

  if (running) {
    return (
      <section className="mx-auto flex max-w-xl flex-col gap-4 rounded-card border border-line bg-surface-card p-6" aria-live="polite">
        <h2 className="text-h5 text-content-primary">Analysing your contract</h2>
        <ol className="flex flex-col gap-3">
          {STEPS.map((label, index) => {
            const done = index < step
            const active = index === step
            return (
              <li key={label} className="flex items-center gap-3 text-body-lg">
                <span
                  className={cn(
                    'flex h-6 w-6 items-center justify-center rounded-full border text-body-sm',
                    done && 'border-success bg-success text-content-inverse',
                    active && 'border-brand text-brand',
                    !done && !active && 'border-line-strong text-content-disabled'
                  )}
                >
                  {done ? (
                    <Check className="h-3 w-3" aria-hidden="true" />
                  ) : active ? (
                    <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                  ) : (
                    index + 1
                  )}
                </span>
                <span className={cn(active || done ? 'text-content-primary' : 'text-content-disabled')}>{label}</span>
              </li>
            )
          })}
        </ol>
        <p className="text-body-sm text-content-secondary">This usually takes under 30 seconds.</p>
      </section>
    )
  }

  return (
    <section className="mx-auto flex max-w-2xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-h4 text-content-primary">
          {status === 'error' ? 'Analysis needs another try' : 'Ready to analyse'}
        </h1>
        <p className="text-body-sm text-content-secondary">
          We will look for these {contractType} terms. Add up to {MAX_CUSTOM_TERMS} of your own before you start.
        </p>
      </div>

      {error ? <Banner tone="danger">{error}</Banner> : null}
      {status === 'processing' && !error ? (
        <Banner tone="info">
          This contract is already being analysed. If it stays like this for more than a minute, start again below.
        </Banner>
      ) : null}

      <div className="flex flex-col gap-3 rounded-card border border-line bg-surface-card p-6">
        <h2 className="text-body-lg text-content-primary">Standard terms</h2>
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {STANDARD_TERMS[contractType].map((term) => (
            <li key={term.name} className="flex flex-col gap-0.5">
              <span className="text-body-lg text-content-primary">{term.name}</span>
              <span className="text-body-sm text-content-secondary">{term.description}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="flex flex-col gap-3 rounded-card border border-line bg-surface-card p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-body-lg text-content-primary">Your custom terms</h2>
          <span className="text-body-sm tabular-nums text-content-secondary">
            {customTerms.length}/{MAX_CUSTOM_TERMS}
          </span>
        </div>

        {customTerms.length > 0 ? (
          <ul className="flex flex-wrap gap-2">
            {customTerms.map((term) => (
              <li key={term}>
                <Badge tone="brand" className="gap-2 py-1">
                  {term}
                  <span className="text-brand-text">Custom</span>
                  <button
                    type="button"
                    onClick={() => setCustomTerms((current) => current.filter((item) => item !== term))}
                    aria-label={`Remove ${term}`}
                    className="rounded-badge hover:bg-brand-border/40"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                </Badge>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-body-sm text-content-secondary">
            For example “Non-compete radius” or “Auto-renewal”. Optional.
          </p>
        )}

        <form onSubmit={addTerm} className="flex flex-col gap-2 sm:flex-row" noValidate>
          <div className="flex-1">
            <Input
              value={draft}
              onChange={(event) => {
                setDraft(event.target.value)
                setTermError(null)
              }}
              placeholder={atLimit ? 'Custom term limit reached' : 'Add a key term'}
              aria-label="Custom key term"
              disabled={atLimit}
              invalid={Boolean(termError)}
              maxLength={80}
            />
            {termError ? (
              <p role="alert" className="mt-1 text-body-sm text-danger-text">
                {termError}
              </p>
            ) : null}
          </div>
          <Button type="submit" variant="secondary" disabled={atLimit || draft.trim().length === 0}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add key term
          </Button>
        </form>
      </div>

      <div>
        <Button onClick={process}>{status === 'error' || error ? 'Try again' : 'Process contract'}</Button>
      </div>
    </section>
  )
}
