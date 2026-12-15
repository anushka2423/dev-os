import type { ReactNode } from 'react'
import { cn } from '@/lib/utils/cn'

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode
  title: string
  description?: string
  action?: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center gap-3 rounded-card border border-dashed border-line-strong bg-surface-card px-6 py-12 text-center',
        className
      )}
    >
      {icon ? <div className="text-content-secondary">{icon}</div> : null}
      <h2 className="text-body-lg text-content-primary">{title}</h2>
      {description ? <p className="max-w-md text-body-sm text-content-secondary">{description}</p> : null}
      {action}
    </div>
  )
}
