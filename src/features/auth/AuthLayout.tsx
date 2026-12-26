import { Bot, CheckCircle2, Plug, Sparkles } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { cn } from '@/shared/lib/cn'

const DEMO_STEPS = [
  {
    id: 'mention',
    label: '01 · 话题协作',
    badge: '@Qgent',
    title: '成员在 Topic 中显式召唤 Agent',
    speaker: '林澈 · 产品',
    message: '@Qgent 帮我梳理本周订单超时相关的 PR，并把结论同步到项目记忆。',
    status: '已触发根运行 · 挂载当前工作区',
    icon: Sparkles,
  },
  {
    id: 'mcp',
    label: '02 · MCP 工具',
    badge: 'MCP 已连接',
    title: '通过项目共享 MCP 与沙箱自主检索',
    speaker: 'Qgent · 默认 Agent',
    message:
      '已调用 github.list_pull_requests 与 mcp.linear.search_issues，发现 2 处超时重试缺陷。',
    status: '计划进度 2 / 3 · 可随时按运行停止',
    icon: Plug,
  },
  {
    id: 'deliver',
    label: '03 · 整条交付',
    badge: '已完成',
    title: '结论沉淀回会话，过程完整可追溯',
    speaker: 'Qgent · 默认 Agent',
    message: '已输出根因定位与修复建议，并在管理员确认后更新「项目记忆 / 支付与超时约定」。',
    status: '耗时 14.2s · 缓存命中 78%',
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
  subtitle: string
  children: ReactNode
  footer?: ReactNode
}) {
  const [activeIndex, setActiveIndex] = useState(0)
  const step = DEMO_STEPS[activeIndex] ?? DEMO_STEPS[0]
  const StepIcon = step.icon

  return (
    <div className="grid min-h-screen grid-cols-1 bg-surface lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <section
        aria-label="产品概览"
        className="relative hidden flex-col justify-between overflow-hidden border-r border-line bg-surface-soft px-12 py-10 lg:flex"
        style={{
          backgroundImage: 'radial-gradient(rgba(21, 28, 41, 0.08) 1px, transparent 1px)',
          backgroundSize: '20px 20px',
        }}
      >
        <div className="flex items-center justify-between">
          <span className="text-[17px] font-semibold tracking-[-0.03em] text-ink-900">Qgents</span>
          <span className="rounded-full border border-line bg-surface px-2.5 py-1 font-mono text-[11px] text-ink-500">
            Desktop AI Workspace
          </span>
        </div>

        <div className="my-auto max-w-[520px] py-10">
          <h1 className="text-[30px] leading-[1.22] font-semibold tracking-[-0.03em] text-ink-900">
            人与 Agent 同屏协作，
            <br />
            在同一项目里共享记忆与工具。
          </h1>
          <p className="mt-3 text-[15px] leading-[1.65] text-ink-500">
            围绕项目组织 Topic、私聊、Agent、Skill、代码仓库与 MCP
            连接。每次调用全程透明，随时可中止。
          </p>

          <div className="mt-8 rounded-[12px] border border-line bg-surface p-5 shadow-[var(--shadow-xs)]">
            <div className="flex items-center gap-1.5 border-b border-line pb-3">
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

              <div className="flex items-center justify-between rounded-[8px] border border-line bg-surface-soft px-3 py-2 text-[12px] text-ink-500">
                <span>{step.title}</span>
                <span className="font-mono tabular-nums text-ink-400">{step.status}</span>
              </div>
            </div>
          </div>
        </div>

        <p className="text-[12px] text-ink-400">
          项目级权限隔离 · 过程可观测 · 面向团队的 AI 协作工作台
        </p>
      </section>

      <main className="flex flex-col items-center justify-center px-6 py-12">
        <div className="w-full max-w-[380px]">
          <div className="mb-8 lg:hidden">
            <span className="text-[18px] font-semibold tracking-[-0.03em] text-ink-900">
              Qgents
            </span>
          </div>

          <div className="mb-6">
            <h2 className="text-[22px] font-semibold tracking-[-0.02em] text-ink-900">{title}</h2>
            <p className="mt-1.5 text-[14px] text-ink-500">{subtitle}</p>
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
