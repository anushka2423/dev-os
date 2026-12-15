'use client'

import { AlertTriangle } from 'lucide-react'
import { Button } from '@/components/ui/button'

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
      <AlertTriangle className="h-8 w-8 text-danger" aria-hidden="true" />
      <h1 className="text-h5 text-content-primary">Something went wrong</h1>
      <p className="max-w-md text-body-sm text-content-secondary">
        An unexpected error occurred. Your data is safe. Try again, and if the problem continues, come back in a few
        minutes.
      </p>
      <Button onClick={reset}>Try again</Button>
    </main>
  )
}
