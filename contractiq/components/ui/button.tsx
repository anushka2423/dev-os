import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils/cn'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
export type ButtonSize = 'sm' | 'md'

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-brand text-content-inverse hover:bg-brand-hover active:bg-brand-active',
  secondary: 'border border-line-strong bg-surface-card text-content-primary hover:bg-surface-subtle',
  ghost: 'bg-transparent text-content-primary hover:bg-surface-subtle',
  danger: 'bg-danger text-content-inverse hover:bg-danger-hover',
}

const SIZES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-body-sm',
  md: 'h-10 px-4 text-body-lg',
}

// Shared by <Button> and by <Link> elements that should look like buttons.
export function buttonClasses(variant: ButtonVariant = 'primary', size: ButtonSize = 'md', className?: string) {
  return cn(
    'inline-flex items-center justify-center gap-2 rounded-button font-medium transition-colors duration-fast',
    'disabled:cursor-not-allowed disabled:bg-surface-subtle disabled:text-content-disabled disabled:hover:bg-surface-subtle',
    VARIANTS[variant],
    SIZES[size],
    className
  )
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant
  size?: ButtonSize
  loading?: boolean
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading = false, disabled, className, children, type = 'button', ...rest },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClasses(variant, size, className)}
      {...rest}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
      {children}
    </button>
  )
})
