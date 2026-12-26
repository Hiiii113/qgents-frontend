import type { HTMLAttributes } from 'react'
import { cn } from '@/shared/lib/cn'

export type TagTone = 'neutral' | 'mark' | 'ok' | 'wait' | 'danger'

const toneClasses: Record<TagTone, string> = {
  neutral: 'bg-surface-sunken text-ink-700',
  mark: 'bg-mark-soft text-mark-strong',
  ok: 'bg-ok-soft text-ok',
  wait: 'bg-wait-soft text-wait',
  danger: 'bg-danger-soft text-danger',
}

export interface TagProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: TagTone
}

export function Tag({ tone = 'neutral', className, ...props }: TagProps) {
  return (
    <span
      className={cn(
        'inline-flex h-[22px] w-fit shrink-0 items-center gap-1 rounded-[5px] px-2 text-[12px] font-medium leading-none',
        toneClasses[tone],
        className,
      )}
      {...props}
    />
  )
}
