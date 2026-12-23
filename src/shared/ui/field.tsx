import type { ComponentProps, ReactNode } from 'react'
import { cn } from '@/shared/lib/cn'

export function Label({ className, htmlFor, ...props }: ComponentProps<'label'>) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: Reusable label primitive; callers associate it with a control via htmlFor.
    <label
      htmlFor={htmlFor}
      className={cn('text-[13px] font-medium leading-none text-ink-700', className)}
      {...props}
    />
  )
}

export interface FieldProps {
  label: ReactNode
  htmlFor: string
  hint?: ReactNode
  error?: ReactNode
  className?: string
  children: ReactNode
}

export function Field({ label, htmlFor, hint, error, className, children }: FieldProps) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {error ? (
        <p role="alert" className="text-[12px] leading-snug text-danger">
          {error}
        </p>
      ) : hint ? (
        <p className="text-[12px] leading-snug text-ink-400">{hint}</p>
      ) : null}
    </div>
  )
}
