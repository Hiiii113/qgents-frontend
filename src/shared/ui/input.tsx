import type { InputHTMLAttributes, TextareaHTMLAttributes } from 'react'
import { cn } from '@/shared/lib/cn'

const baseControl =
  'w-full rounded-[8px] border border-line-strong bg-surface text-[14px] text-ink-900 placeholder:text-ink-400 transition-colors focus:border-mark focus:outline-none focus:ring-3 focus:ring-mark-soft disabled:cursor-not-allowed disabled:bg-surface-soft disabled:text-ink-400'

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(baseControl, 'h-[36px] px-3', className)} {...props} />
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(baseControl, 'min-h-[84px] px-3 py-2', className)} {...props} />
}
