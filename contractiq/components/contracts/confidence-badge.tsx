import { AlertTriangle } from 'lucide-react'
import { Badge, type BadgeTone } from '@/components/ui/badge'
import { BAND_LABEL, confidenceBand, type ConfidenceBand } from '@/lib/utils/confidence'

const TONE: Record<ConfidenceBand, BadgeTone> = { high: 'success', medium: 'warning', low: 'danger' }

export function ConfidenceBadge({ score }: { score: number }) {
  const band = confidenceBand(score)
  return (
    <Badge tone={TONE[band]} className="tabular-nums">
      {band === 'low' ? <AlertTriangle className="h-3 w-3" aria-hidden="true" /> : null}
      {score}% · {BAND_LABEL[band]}
    </Badge>
  )
}
