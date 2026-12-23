import { X } from 'lucide-react'
import { create } from 'zustand'
import { cn } from '@/shared/lib/cn'

export type ToastTone = 'neutral' | 'ok' | 'wait' | 'danger'

export interface ToastItem {
  id: string
  title: string
  description?: string
  tone?: ToastTone
}

export interface ToastInput {
  title: string
  description?: string
  tone?: ToastTone
  duration?: number
}

interface ToastState {
  toasts: ToastItem[]
  push: (input: ToastInput) => string
  dismiss: (id: string) => void
  clear: () => void
}

let toastCounter = 0

export const useToastStore = create<ToastState>((set, get) => ({
  toasts: [],
  push: (input) => {
    toastCounter += 1
    const id = `toast-${Date.now()}-${toastCounter}`
    const item: ToastItem = {
      id,
      title: input.title,
      description: input.description,
      tone: input.tone ?? 'neutral',
    }
    set((state) => ({ toasts: [...state.toasts, item] }))
    const duration = input.duration ?? 4000
    if (duration > 0 && typeof window !== 'undefined') {
      window.setTimeout(() => {
        get().dismiss(id)
      }, duration)
    }
    return id
  },
  dismiss: (id) => set((state) => ({ toasts: state.toasts.filter((item) => item.id !== id) })),
  clear: () => set({ toasts: [] }),
}))

export function toast(input: ToastInput | string): string {
  const payload: ToastInput = typeof input === 'string' ? { title: input } : input
  return useToastStore.getState().push(payload)
}

export function dismissToast(id: string): void {
  useToastStore.getState().dismiss(id)
}

const toneDotClasses: Record<ToastTone, string> = {
  neutral: 'bg-ink-400',
  ok: 'bg-ok',
  wait: 'bg-wait',
  danger: 'bg-danger',
}

export function ToastViewport() {
  const toasts = useToastStore((state) => state.toasts)
  const dismiss = useToastStore((state) => state.dismiss)

  if (toasts.length === 0) return null

  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-[calc(100%-2rem)] max-w-[340px] flex-col gap-2">
      {toasts.map((item) => (
        <div
          key={item.id}
          role="status"
          className="pointer-events-auto flex items-start gap-2.5 rounded-[10px] border border-line bg-surface px-3.5 py-3 shadow-popover"
        >
          <span
            className={cn(
              'mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full',
              toneDotClasses[item.tone ?? 'neutral'],
            )}
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-medium text-ink-900">{item.title}</p>
            {item.description ? (
              <p className="mt-0.5 text-[12px] leading-snug text-ink-500">{item.description}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => dismiss(item.id)}
            className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[4px] text-ink-400 transition-colors hover:bg-surface-sunken hover:text-ink-900"
            aria-label="关闭提示"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  )
}
