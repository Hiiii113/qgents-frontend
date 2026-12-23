import { cn } from '@/shared/lib/cn'

export type AvatarSize = 'xs' | 'sm' | 'md' | 'lg'

const sizeClasses: Record<AvatarSize, string> = {
  xs: 'h-6 w-6 text-[10px]',
  sm: 'h-7 w-7 text-[11px]',
  md: 'h-9 w-9 text-[12px]',
  lg: 'h-11 w-11 text-[14px]',
}

const toneClasses = [
  'bg-surface-sunken text-ink-700',
  'bg-mark-soft text-mark',
  'bg-ok-soft text-ok',
  'bg-wait-soft text-wait',
  'bg-surface-sunken text-ink-500',
  'bg-mark-soft text-mark-strong',
] as const

function hashString(value: string): number {
  let hash = 0
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0
  }
  return hash
}

function getInitials(name?: string, email?: string): string {
  const source = (name?.trim() || email?.trim() || '?').replace(/\s+/g, ' ')
  const parts = source.split(' ')
  if (parts.length >= 2) {
    const first = parts[0]?.[0] ?? ''
    const second = parts[1]?.[0] ?? ''
    return `${first}${second}`.toUpperCase()
  }
  const single = parts[0] ?? '?'
  if (/[\u3400-\u9fff]/u.test(single)) {
    return single.slice(0, 2)
  }
  return single.slice(0, 2).toUpperCase()
}

export interface AvatarProps {
  name?: string
  email?: string
  size?: AvatarSize
  className?: string
  decorative?: boolean
}

export function Avatar({ name, email, size = 'md', className, decorative = false }: AvatarProps) {
  const label = name?.trim() || email?.trim() || '用户'
  const tone = toneClasses[hashString(label) % toneClasses.length] ?? toneClasses[0]
  const initials = getInitials(name, email)
  const accessibilityProps = decorative
    ? { 'aria-hidden': true as const }
    : { role: 'img' as const, 'aria-label': label }

  return (
    <span
      className={cn(
        'inline-flex shrink-0 select-none items-center justify-center overflow-hidden rounded-full border border-line font-medium leading-none',
        sizeClasses[size],
        tone,
        className,
      )}
      title={decorative ? undefined : label}
      {...accessibilityProps}
    >
      {initials}
    </span>
  )
}
