import { Bot, CheckCircle2, Moon, Plug, Sparkles, Sun } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { cn } from '@/shared/lib/cn'
import { useTheme } from '@/shared/theme'

const DEMO_STEPS = [
  {
    id: 'mention',
    label: '话题协作',
    badge: '@Qgent',
    speaker: '林澈',
    message: '@Qgent 梳理本周订单超时相关的 PR，并更新项目记忆。',
    status: '挂载工作区',
    icon: Sparkles,
  },
  {
    id: 'mcp',
    label: 'MCP 工具',
    badge: 'MCP',
    speaker: 'Qgent',
    message: '已调用 github.list_pull_requests 与 linear.search_issues，定位到 2 处超时重试缺陷。',
    status: '计划 2 / 3',
    icon: Plug,
  },
  {
    id: 'deliver',
    label: '交付沉淀',
    badge: '已完成',
    speaker: 'Qgent',
    message: '已输出根因与修复建议，并在确认后写入项目记忆。',
    status: '14.2s · 缓存 78%',
    icon: CheckCircle2,
  },
] as const

export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string
  subtitle?: string
  children: ReactNode
  footer?: ReactNode
}) {
  const [activeIndex, setActiveIndex] = useState(0)
  const { resolved, toggle } = useTheme()
  const step = DEMO_STEPS[activeIndex] ?? DEMO_STEPS[0]
  const StepIcon = step.icon

  return (
    <div className="relative grid min-h-screen grid-cols-1 bg-surface lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <button
        type="button"
        onClick={toggle}
        aria-label={resolved === 'dark' ? '切换浅色模式' : '切换黑夜模式'}
        className="fixed top-4 right-4 z-20 inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-line bg-surface-elevated text-ink-500 transition-colors hover:border-line-strong hover:text-ink-900"
      >
        {resolved === 'dark' ? (
          <Sun className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Moon className="h-4 w-4" aria-hidden="true" />
        )}
      </button>

      <section
        aria-label="产品概览"
        className="relative hidden flex-col justify-between overflow-hidden border-r border-line bg-surface-soft px-12 py-10 lg:flex"
        style={{
          backgroundImage: 'radial-gradient(rgba(128, 128, 128, 0.14) 1px, transparent 1px)',
          backgroundSize: '20px 20px',
        }}
      >
        <span className="text-[16px] font-semibold tracking-[-0.03em] text-ink-900">Qgents</span>

        <div className="my-auto max-w-[480px] py-10">
          <h1 className="text-[28px] leading-[1.24] font-semibold tracking-[-0.03em] text-ink-900">
            人与 Agent 同屏协作
          </h1>

          <div className="mt-7 rounded-[12px] border border-line bg-surface-elevated p-5 shadow-[var(--shadow-xs)]">
            <div className="flex items-center gap-1 border-b border-line pb-3">
              {DEMO_STEPS.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  className={cn(
                    'rounded-[6px] px-2.5 py-1 text-[12px] font-medium transition-colors',
                    idx === activeIndex
                      ? 'bg-mark-soft text-mark-strong'
                      : 'text-ink-500 hover:bg-surface-sunken hover:text-ink-900',
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="mt-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[13px] font-medium text-ink-900">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-[6px] border border-mark-line bg-mark-soft text-mark-strong">
                    <Bot className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <span>{step.speaker}</span>
                </div>
                <span className="inline-flex items-center gap-1 rounded-[5px] bg-surface-sunken px-2 py-0.5 font-mono text-[11px] text-ink-700">
                  <StepIcon className="h-3 w-3 text-mark" aria-hidden="true" />
                  {step.badge}
                </span>
              </div>

              <p className="text-[14px] leading-[1.65] text-ink-700">{step.message}</p>

              <div className="flex justify-end font-mono text-[11px] text-ink-400 tabular-nums">
                {step.status}
              </div>
            </div>
          </div>
        </div>

        <span className="font-mono text-[11px] text-ink-400">Qgents Workspace</span>
      </section>

      <main className="flex flex-col items-center justify-center px-6 py-12">
        <div className="w-full max-w-[360px]">
          <div className="mb-8 lg:hidden">
            <span className="text-[17px] font-semibold tracking-[-0.03em] text-ink-900">
              Qgents
            </span>
          </div>

          <div className="mb-6">
            <h2 className="text-[20px] font-semibold tracking-[-0.02em] text-ink-900">{title}</h2>
            {subtitle ? <p className="mt-1 text-[13px] text-ink-500">{subtitle}</p> : null}
          </div>

          {children}

          {footer ? (
            <div className="mt-6 border-t border-line pt-5 text-center text-[13px] text-ink-500">
              {footer}
            </div>
          ) : null}
        </div>
      </main>
    </div>
  )
}
