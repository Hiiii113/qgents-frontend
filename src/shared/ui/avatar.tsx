import { Bot } from 'lucide-react'
import { cn } from '@/shared/lib/cn'

export interface AvatarProps {
  name: string
  src?: string | null
  size?: 'xs' | 'sm' | 'md' | 'lg'
  isAgent?: boolean
  className?: string
}

const sizeMap = {
  xs: 'h-6 w-6 text-[11px] rounded-[6px]',
  sm: 'h-7 w-7 text-[12px] rounded-[7px]',
  md: 'h-8 w-8 text-[13px] rounded-[8px]',
  lg: 'h-11 w-11 text-[15px] rounded-[10px]',
} as const

function initialsOf(name: string): string {
  const clean = name.trim()
  if (!clean) return '?'
  return clean.slice(0, 1).toUpperCase()
}

export function Avatar({ name, src, size = 'md', isAgent = false, className }: AvatarProps) {
  if (src) {
    return (
      <img
        src={src}
        alt={name}
        className={cn('shrink-0 border border-line object-cover', sizeMap[size], className)}
      />
    )
  }

  return (
    <span
      role="img"
      aria-label={name}
      className={cn(
        'inline-flex shrink-0 items-center justify-center border font-semibold select-none',
        isAgent
          ? 'border-mark-line bg-mark-soft text-mark-strong'
          : 'border-line bg-surface-sunken text-ink-700',
        sizeMap[size],
        className,
      )}
    >
      {isAgent ? <Bot className="h-3.5 w-3.5" aria-hidden="true" /> : initialsOf(name)}
    </span>
  )
}
