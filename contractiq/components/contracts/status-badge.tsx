import { AlertCircle, CheckCircle2, Clock, Loader2 } from 'lucide-react'
import { Badge, type BadgeTone } from '@/components/ui/badge'
import type { ContractStatus } from '@/types'

const CONFIG: Record<ContractStatus, { label: string; tone: BadgeTone; Icon: typeof Clock }> = {
  completed: { label: 'Completed', tone: 'success', Icon: CheckCircle2 },
  processing: { label: 'Processing', tone: 'brand', Icon: Loader2 },
  error: { label: 'Error', tone: 'danger', Icon: AlertCircle },
  uploaded: { label: 'Not analysed', tone: 'warning', Icon: Clock },
}

export function StatusBadge({ status }: { status: ContractStatus }) {
  const { label, tone, Icon } = CONFIG[status]
  return (
    <Badge tone={tone}>
      <Icon className={status === 'processing' ? 'h-3 w-3 animate-spin' : 'h-3 w-3'} aria-hidden="true" />
      {label}
    </Badge>
  )
}
