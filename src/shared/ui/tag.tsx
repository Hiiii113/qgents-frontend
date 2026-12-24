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

const DOT_TONES = new Set<TagTone>(['ok', 'wait', 'danger'])

export interface TagProps extends ComponentProps<'span'> {
  tone?: TagTone
}

export function Tag({ className, tone = 'neutral', children, ...props }: TagProps) {
  return (
    <span
      className={cn(
        'inline-flex h-[22px] w-fit shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[6px] border px-2 text-[12px] font-medium leading-none',
        toneClasses[tone],
        className,
      )}
      {...props}
    >
      {DOT_TONES.has(tone) ? (
        <span aria-hidden="true" className="h-[5px] w-[5px] shrink-0 rounded-full bg-current" />
      ) : null}
      {children}
    </span>
  )
}
