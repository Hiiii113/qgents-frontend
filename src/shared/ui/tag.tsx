import type { ComponentProps } from 'react'
import { cn } from '@/shared/lib/cn'

export type TagTone = 'neutral' | 'ok' | 'wait' | 'danger' | 'agent'

const toneClasses: Record<TagTone, string> = {
  neutral: 'border-line bg-surface-sunken text-ink-500',
  ok: 'border-transparent bg-ok-soft text-ok',
  wait: 'border-transparent bg-wait-soft text-wait',
  danger: 'border-transparent bg-danger-soft text-danger',
  agent: 'border-mark-line bg-mark-soft text-mark-strong',
}

export interface TagProps extends ComponentProps<'span'> {
  tone?: TagTone
}

export function Tag({ className, tone = 'neutral', ...props }: TagProps) {
  return (
    <span
      className={cn(
        'inline-flex h-[22px] items-center gap-1 whitespace-nowrap rounded-full border px-2 text-[12px] font-medium leading-none',
        toneClasses[tone],
        className,
      )}
      {...props}
    />
  )
}
