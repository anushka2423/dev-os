import { Scale } from 'lucide-react'
import { DISCLAIMER } from '@/lib/constants'

export function DisclaimerBanner() {
  return (
    <div className="flex items-start gap-2 rounded-card border border-warning-border bg-warning-subtle px-3 py-2 text-body-sm text-warning-text">
      <Scale className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <p>{DISCLAIMER}</p>
    </div>
  )
}
