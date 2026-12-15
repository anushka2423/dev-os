import { forwardRef, type InputHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { cn } from '@/lib/utils/cn'

const FIELD =
  'w-full rounded-input border bg-surface-card px-3 text-body-lg text-content-primary placeholder:text-content-disabled ' +
  'transition-colors duration-fast hover:border-line-strong disabled:cursor-not-allowed disabled:bg-surface-subtle disabled:text-content-disabled'

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }>(
  function Input({ className, invalid, ...rest }, ref) {
    return (
      <input
        ref={ref}
        aria-invalid={invalid || undefined}
        className={cn(FIELD, 'h-10', invalid ? 'border-danger' : 'border-line', className)}
        {...rest}
      />
    )
  }
)

export const Textarea = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }
>(function Textarea({ className, invalid, ...rest }, ref) {
  return (
    <textarea
      ref={ref}
      aria-invalid={invalid || undefined}
      className={cn(FIELD, 'min-h-[40px] resize-y py-2', invalid ? 'border-danger' : 'border-line', className)}
      {...rest}
    />
  )
})
