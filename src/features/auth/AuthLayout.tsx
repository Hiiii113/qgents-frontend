import { Activity, FileText, GitBranch, Hash } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { cn } from '@/shared/lib/cn'
import { Avatar, Tag } from '@/shared/ui'

interface AuthLayoutProps {
  children: ReactNode
}

const studioSteps = [
  {
    title: '发起讨论',
    reply: '收到。我先检查登录表单和按钮的配色。',
    detail: '正在读取 gate.css',
    icon: FileText,
    status: '已接收',
  },
  {
    title: '跟进进度',
    reply: '已调深提示文字，正在检查按钮的不同状态。',
    detail: '检查登录页对比度',
    icon: Activity,
    status: '运行中',
  },
  {
    title: '查看结果',
    reply: '对比度已调整，测试全部通过。可以预览改动了。',
    detail: 'PR #42 · 优化登录页对比度',
    icon: GitBranch,
    status: '已完成',
  },
] as const

function StudioPreview() {
  const [index, setIndex] = useState(0)
  const step = studioSteps[index] ?? studioSteps[0]
  const StepIcon = step.icon

  return (
    <section aria-label="话题协作演示">
      <div className="overflow-hidden rounded-[18px] border border-line bg-surface shadow-lg">
        <div className="flex h-12 items-center gap-2 border-b border-line bg-surface-soft px-5">
          <Hash className="h-4 w-4 text-ink-400" aria-hidden="true" />
          <strong className="text-[14px] font-semibold text-ink-900">官网改版</strong>
          <span className="ml-auto text-[12px] text-ink-400">协作演示</span>
        </div>

        <div className="px-5 pb-5 pt-5">
          <div className="flex items-start gap-3">
            <Avatar name="何悦" size="sm" decorative />
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 text-[13px] font-semibold text-ink-900">
                何悦
                <time className="text-[12px] font-normal tabular-nums text-ink-400">10:24</time>
              </p>
              <p className="mt-0.5 text-[15px] leading-[1.65] text-ink-700">
                <span className="font-medium text-mark">@Qgent</span> 帮我调整登录页的对比度，提个
                PR。
              </p>
            </div>
          </div>

          <div className="mt-4 flex items-start gap-3">
            <Avatar name="Qgent" type="agent" size="sm" decorative />
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 text-[13px] font-semibold text-ink-900">
                Qgent
                <Tag tone="agent">Agent</Tag>
                <time className="text-[12px] font-normal tabular-nums text-ink-400">10:25</time>
              </p>
              <div key={index} className="studio-reply" aria-live="polite">
                <p className="mt-1 text-[15px] leading-[1.65] text-ink-700">{step.reply}</p>
                <div className="mt-3 flex items-center gap-2 rounded-[10px] bg-surface-soft px-3 py-2.5 text-[13px] text-ink-700">
                  <StepIcon className="h-4 w-4 shrink-0 text-ink-400" aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate">{step.detail}</span>
                  <Tag tone={index === 2 ? 'ok' : 'agent'}>{step.status}</Tag>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap justify-center gap-2 sm:gap-7">
        {studioSteps.map((item, itemIndex) => {
          const active = itemIndex === index
          return (
            <button
              key={item.title}
              type="button"
              aria-pressed={active}
              onClick={() => setIndex(itemIndex)}
              className={cn(
                'flex items-center gap-2 rounded-[8px] p-1.5 text-[13px] font-medium transition-colors',
                active ? 'text-ink-900' : 'text-ink-500 hover:text-mark-strong',
              )}
            >
              <span
                className={cn(
                  'grid h-[22px] w-[22px] place-items-center rounded-full border text-[12px] tabular-nums transition-colors',
                  active
                    ? 'border-ink-900 bg-ink-900 text-white'
                    : 'border-line-strong bg-surface text-ink-500',
                )}
              >
                {itemIndex + 1}
              </span>
              {item.title}
            </button>
          )
        })}
      </div>
    </section>
  )
}

export function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <div className="grid min-h-dvh grid-cols-1 bg-surface text-ink-700 lg:grid-cols-[minmax(0,1.15fr)_minmax(420px,1fr)]">
      <aside className="auth-stage relative hidden min-h-dvh place-items-center overflow-hidden border-r border-line px-[7%] pb-16 pt-[94px] lg:grid">
        <div className="absolute left-[7%] top-8 flex items-center text-[21px] font-semibold leading-none tracking-[-0.04em] text-ink-900">
          Qgents
        </div>

        <div className="relative grid w-full max-w-[510px] gap-[clamp(28px,5vh,56px)]">
          <h2 className="text-[clamp(36px,4vw,54px)] font-bold leading-[1.17] tracking-[-0.045em] text-ink-900">
            和 <span className="font-semibold text-ink-400">Agent</span> 一起，
            <br />
            把讨论变成代码。
          </h2>
          <StudioPreview />
        </div>
      </aside>

      <main className="flex min-h-dvh flex-col items-center justify-center bg-surface px-6 py-12">
        <div className="w-full max-w-[380px]">
          <div className="mb-8 flex items-center lg:hidden">
            <span className="text-[21px] font-semibold leading-none tracking-[-0.04em] text-ink-900">
              Qgents
            </span>
          </div>
          {children}
        </div>
      </main>
    </div>
  )
}
