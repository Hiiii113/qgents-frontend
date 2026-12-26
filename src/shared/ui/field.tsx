import type { ReactNode } from 'react'
import { cn } from '@/shared/lib/cn'

export interface FieldProps {
  label: string
  htmlFor?: string
  hint?: string
  error?: string | null
  children: ReactNode
  className?: string
}

export function Field({ label, htmlFor, hint, error, children, className }: FieldProps) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={htmlFor} className="text-[13px] font-medium text-ink-700">
        {label}
      </label>
      {children}
      {error ? (
        <p className="text-[12px] text-danger" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-[12px] text-ink-400">{hint}</p>
      ) : null}
    </div>
  )
}

export interface EmptyStateProps {
  icon?: ReactNode
  title: string
  description?: string
  action?: ReactNode
  className?: string
}

export function EmptyState({ icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-[10px] border border-dashed border-line-strong bg-surface-soft/50 px-6 py-12 text-center',
        className,
      )}
    >
      {icon ? <div className="mb-3 text-ink-400">{icon}</div> : null}
      <p className="text-[15px] font-medium text-ink-900">{title}</p>
      {description ? (
        <p className="mt-1 max-w-[380px] text-[13px] text-ink-500">{description}</p>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-[6px] bg-surface-sunken', className)} />
}
