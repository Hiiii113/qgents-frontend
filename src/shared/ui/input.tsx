import type { ComponentProps } from 'react'
import { cn } from '@/shared/lib/cn'

export type InputProps = ComponentProps<'input'>

export function Input({ className, ...props }: InputProps) {
  return (
    <input
      className={cn(
        'h-[34px] w-full rounded-[8px] border border-line-strong bg-surface px-3 text-[14px] text-ink-900 shadow-xs transition-colors placeholder:text-ink-400 hover:border-[rgba(21,28,41,0.24)] focus:border-mark focus:outline-none focus:ring-[3px] focus:ring-mark-soft aria-[invalid=true]:border-danger aria-[invalid=true]:ring-danger-soft disabled:cursor-not-allowed disabled:bg-surface-sunken disabled:text-ink-400',
        className,
      )}
      {...props}
    />
  )
}
