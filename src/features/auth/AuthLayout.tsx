import { FileText } from 'lucide-react'
import type { ReactNode } from 'react'
import { Avatar, BrandMark, Tag } from '@/shared/ui'

interface AuthLayoutProps {
  children: ReactNode
}

export function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <div className="flex min-h-screen w-full bg-surface text-ink-700">
      <aside className="hidden min-h-screen w-[46%] max-w-[620px] shrink-0 grid-cols-1 grid-rows-[auto_1fr_auto] border-r border-line bg-surface-soft px-10 py-10 lg:grid xl:px-14">
        <div className="flex items-center gap-2.5">
          <BrandMark className="h-7 w-7" />
          <span className="text-[15px] font-semibold tracking-[-0.01em] text-ink-900">Qgents</span>
        </div>

        <div className="py-10">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-mark">
            团队 AI 协作桌面
          </p>
          <h2 className="mt-3 max-w-[420px] text-[30px] font-semibold leading-[1.25] tracking-[-0.02em] text-ink-900">
            把讨论、任务与代理运行，收进同一张安静的工作台。
          </h2>
          <p className="mt-3 max-w-[400px] text-[14px] leading-relaxed text-ink-500">
            在项目中与团队和 @Qgent 并行协作，每一次运行都有清晰的过程与结果。
          </p>

          <div className="mt-9 max-w-[430px] rounded-[14px] border border-line bg-surface p-4 shadow-card">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Avatar name="林夏" size="sm" decorative />
                <div>
                  <p className="text-[13px] font-medium leading-tight text-ink-900">林夏</p>
                  <p className="mt-0.5 text-[11px] leading-tight text-ink-400">产品 · 发布频道</p>
                </div>
              </div>
              <span className="font-mono text-[11px] tabular-nums text-ink-400">10:42</span>
            </div>

            <div className="mt-3 rounded-[10px] border border-line bg-surface-soft px-3 py-2.5 text-[13px] leading-relaxed text-ink-700">
              <span className="font-medium text-mark">@Qgent</span>{' '}
              帮我把本周发布说明整理成一页摘要，并标注风险项。
            </div>

            <div className="mt-3 overflow-hidden rounded-[10px] border border-mark-line bg-surface">
              <div className="flex items-center justify-between border-b border-line bg-surface-soft px-3 py-2">
                <div className="flex items-center gap-2">
                  <span className="relative flex h-2 w-2" aria-hidden="true">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-mark opacity-50" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-mark" />
                  </span>
                  <span className="text-[12px] font-medium text-ink-900">Qgent</span>
                  <Tag tone="agent">运行中</Tag>
                </div>
                <span className="font-mono text-[11px] tabular-nums text-ink-400">12.4s</span>
              </div>
              <div className="space-y-2 px-3 py-3">
                <div className="flex items-center gap-2 text-[12px] text-ink-500">
                  <FileText className="h-3.5 w-3.5 text-ink-400" aria-hidden="true" />
                  <span className="font-mono text-[11px] tabular-nums text-ink-400">01</span>
                  <span>读取 release-notes.md</span>
                </div>
                <div className="rounded-[6px] bg-surface-sunken px-2.5 py-2 font-mono text-[11px] leading-relaxed text-ink-500">
                  <p>- 支付回调重试已合并</p>
                  <p>- 灰度发布顺延至周四</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        <p className="text-[12px] text-ink-400">Quiet Neutral Desktop Workspace</p>
      </aside>

      <main className="flex min-h-screen min-w-0 flex-1 items-center justify-center bg-surface px-5 py-10 sm:px-8">
        <div className="w-full max-w-[380px]">
          <div className="mb-7 flex items-center gap-2.5 min-[901px]:hidden">
            <BrandMark className="h-7 w-7" />
            <span className="text-[15px] font-semibold tracking-[-0.01em] text-ink-900">
              Qgents
            </span>
          </div>
          {children}
        </div>
      </main>
    </div>
  )
}
