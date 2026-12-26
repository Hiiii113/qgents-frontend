import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { cn } from '@/shared/lib/cn'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
export type ButtonSize = 'sm' | 'md' | 'icon'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  leadingIcon?: ReactNode
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-ink-900 text-surface hover:opacity-90 active:opacity-85 disabled:bg-surface-sunken disabled:text-ink-300',
  secondary:
    'border border-line-strong bg-surface text-ink-700 hover:bg-surface-soft hover:text-ink-900 disabled:opacity-50',
  ghost:
    'bg-transparent text-ink-500 hover:bg-surface-sunken hover:text-ink-900 disabled:opacity-50',
  danger:
    'border border-danger/30 bg-danger-soft text-danger hover:bg-danger hover:text-danger-fg focus-visible:bg-danger focus-visible:text-danger-fg disabled:opacity-50',
}

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'h-[30px] rounded-[7px] px-2.5 text-[13px] gap-1.5',
  md: 'h-[34px] rounded-[8px] px-3.5 text-[13px] gap-1.5',
  icon: 'h-[32px] w-[32px] rounded-[8px] p-0',
}

export function Button({
  variant = 'secondary',
  size = 'md',
  leadingIcon,
  className,
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex shrink-0 items-center justify-center whitespace-nowrap font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mark/40 disabled:cursor-not-allowed',
        variantClasses[variant],
        sizeClasses[size],
        className,
      )}
      {...props}
    >
      {leadingIcon}
      {children}
    </button>
  )
}
