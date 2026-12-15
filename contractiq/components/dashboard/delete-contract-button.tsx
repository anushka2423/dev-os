'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Banner } from '@/components/ui/banner'
import type { ApiError } from '@/types'

export function DeleteContractButton({ id, name, redirectTo }: { id: string; name: string; redirectTo?: string }) {
  const router = useRouter()
  const [confirming, setConfirming] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function remove() {
    setPending(true)
    setError(null)
    try {
      const response = await fetch(`/api/contracts/${id}`, { method: 'DELETE' })
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as ApiError | null
        setError(body?.error.message ?? 'We could not delete this contract. Please try again.')
        return
      }
      setConfirming(false)
      if (redirectTo) router.push(redirectTo)
      router.refresh()
    } catch {
      setError('We could not reach the server. Check your connection and try again.')
    } finally {
      setPending(false)
    }
  }

  if (!confirming) {
    return (
      <Button variant="ghost" size="sm" onClick={() => setConfirming(true)} aria-label={`Delete ${name}`}>
        <Trash2 className="h-4 w-4" aria-hidden="true" />
        <span className="hidden sm:inline">Delete</span>
      </Button>
    )
  }

  return (
    <div
      role="alertdialog"
      aria-label={`Delete ${name}`}
      className="flex max-w-xs flex-col gap-2 rounded-card border border-danger-border bg-danger-subtle p-3"
    >
      <p className="text-body-sm text-danger-text">
        Delete this contract, its key terms and chat history? This cannot be undone.
      </p>
      {error ? <Banner tone="danger">{error}</Banner> : null}
      <div className="flex gap-2">
        <Button variant="danger" size="sm" loading={pending} onClick={remove}>
          Delete
        </Button>
        <Button variant="secondary" size="sm" disabled={pending} onClick={() => setConfirming(false)}>
          Cancel
        </Button>
      </div>
    </div>
  )
}
