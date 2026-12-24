import type { ReactNode } from 'react'
import { cn } from '@/shared/lib/cn'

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
      className={cn('flex flex-col items-center justify-center px-6 py-12 text-center', className)}
    >
      {icon ? (
        <div className="mb-3 grid h-10 w-10 place-items-center rounded-[10px] bg-surface-sunken text-ink-500">
          {icon}
        </div>
      ) : null}
      <h2 className="text-[15px] font-semibold text-ink-900">{title}</h2>
      {description ? (
        <p className="mt-1.5 max-w-[380px] text-[13px] leading-relaxed text-ink-500">
          {description}
        </p>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  )
}
