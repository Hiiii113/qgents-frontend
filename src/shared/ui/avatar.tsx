import type { CSSProperties } from 'react'
import { cn } from '@/shared/lib/cn'

export type AvatarSize = 'xs' | 'sm' | 'md' | 'lg'
export type AvatarType = 'user' | 'agent'

const sizeClasses: Record<AvatarSize, string> = {
  xs: 'h-7 w-7 text-[12px]',
  sm: 'h-8 w-8 text-[12px]',
  md: 'h-9 w-9 text-[13px]',
  lg: 'h-11 w-11 text-[15px]',
}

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

function getAgentGlyph(name?: string): string {
  const trimmed = name?.trim()
  if (!trimmed) return 'Q'
  return Array.from(trimmed)[0]?.toUpperCase() ?? 'Q'
}

export interface AvatarProps {
  name?: string
  email?: string
  size?: AvatarSize
  type?: AvatarType
  className?: string
  decorative?: boolean
}

export function Avatar({
  name,
  email,
  size = 'md',
  type = 'user',
  className,
  decorative = false,
}: AvatarProps) {
  const label = name?.trim() || email?.trim() || '用户'
  const isAgent = type === 'agent'
  const hue = hashString(label) % 360
  const style: CSSProperties | undefined = isAgent
    ? undefined
    : {
        backgroundColor: `hsl(${hue} 55% 93%)`,
        color: `hsl(${hue} 40% 33%)`,
      }
  const glyph = isAgent ? getAgentGlyph(name) : getInitials(name, email)
  const accessibilityProps = decorative
    ? { 'aria-hidden': true as const }
    : { role: 'img' as const, 'aria-label': label }

  return (
    <span
      className={cn(
        'inline-flex shrink-0 select-none items-center justify-center overflow-hidden rounded-[32%] font-semibold leading-none',
        sizeClasses[size],
        isAgent && 'border border-mark/15 bg-mark-soft text-mark-strong',
        className,
      )}
      style={style}
      title={decorative ? undefined : label}
      {...accessibilityProps}
    >
      {glyph}
    </span>
  )
}
