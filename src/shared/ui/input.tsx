import { ChevronDown } from 'lucide-react'
import type { InputHTMLAttributes, Ref, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react'
import { cn } from '@/shared/lib/cn'

const baseControl =
  'w-full rounded-[8px] border border-line-strong bg-surface text-[13px] text-ink-900 placeholder:text-ink-400 transition-colors focus:border-mark focus:outline-none focus:ring-3 focus:ring-mark-soft disabled:cursor-not-allowed disabled:bg-surface-soft disabled:text-ink-400'

export function Input({
  className,
  ref,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { ref?: Ref<HTMLInputElement> }) {
  return <input ref={ref} className={cn(baseControl, 'h-[34px] px-3', className)} {...props} />
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(baseControl, 'min-h-[84px] px-3 py-2', className)} {...props} />
}

export function Select({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="relative inline-flex items-center">
      <select
        className={cn(
          baseControl,
          'h-[34px] w-auto appearance-none pr-8 pl-3 text-[13px]',
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-ink-400"
        aria-hidden="true"
      />
    </div>
  )
}
