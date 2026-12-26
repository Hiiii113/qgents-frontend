import * as RadixDialog from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/shared/lib/cn'

export const Dialog = RadixDialog.Root
export const DialogTrigger = RadixDialog.Trigger
export const DialogClose = RadixDialog.Close

export interface DialogContentProps {
  title: string
  description?: string
  children: ReactNode
  className?: string
  hideClose?: boolean
}

export function DialogContent({
  title,
  description,
  children,
  className,
  hideClose = false,
}: DialogContentProps) {
  return (
    <RadixDialog.Portal>
      <RadixDialog.Overlay className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] dark:bg-black/70" />
      <RadixDialog.Content
        className={cn(
          'fixed top-1/2 left-1/2 z-50 max-h-[85vh] w-[min(92vw,460px)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-[12px] border border-line-strong bg-surface-elevated p-5 shadow-[var(--shadow-popover)] focus:outline-none',
          className,
        )}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <RadixDialog.Title className="text-[15px] font-semibold tracking-[-0.01em] text-ink-900">
              {title}
            </RadixDialog.Title>
            {description ? (
              <RadixDialog.Description className="mt-1 text-[13px] text-ink-500">
                {description}
              </RadixDialog.Description>
            ) : null}
          </div>
          {!hideClose ? (
            <RadixDialog.Close
              aria-label="关闭弹窗"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] text-ink-400 transition-colors hover:bg-surface-sunken hover:text-ink-900"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </RadixDialog.Close>
          ) : null}
        </div>
        {children}
      </RadixDialog.Content>
    </RadixDialog.Portal>
  )
}
