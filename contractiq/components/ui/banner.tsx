import type { ReactNode } from 'react'
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react'
import { cn } from '@/lib/utils/cn'

export type BannerTone = 'info' | 'success' | 'warning' | 'danger'

const TONES: Record<BannerTone, { box: string; Icon: typeof Info }> = {
  info: { box: 'border-brand-border bg-brand-subtle text-brand-text', Icon: Info },
  success: { box: 'border-success-border bg-success-subtle text-success-text', Icon: CheckCircle2 },
  warning: { box: 'border-warning-border bg-warning-subtle text-warning-text', Icon: AlertTriangle },
  danger: { box: 'border-danger-border bg-danger-subtle text-danger-text', Icon: XCircle },
}

export function Banner({
  tone = 'info',
  children,
  action,
  className,
}: {
  tone?: BannerTone
  children: ReactNode
  action?: ReactNode
  className?: string
}) {
  const { box, Icon } = TONES[tone]
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cn('flex items-start gap-3 rounded-card border p-3 text-body-sm', box, className)}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1">{children}</div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  )
}
