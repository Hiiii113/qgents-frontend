import { cn } from '@/shared/lib/cn'

export interface BrandMarkProps {
  className?: string
  title?: string
}

export function BrandMark({ className, title }: BrandMarkProps) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      className={cn('h-7 w-7 shrink-0', className)}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <rect width="32" height="32" rx="9" fill="#101114" />
      <circle cx="15.5" cy="15.5" r="6.75" stroke="#FFFFFF" strokeWidth="2.5" />
      <path d="M19.5 19.5L23.5 23.5" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="24" cy="8.5" r="1.75" fill="#126BE0" />
    </svg>
  )
}
