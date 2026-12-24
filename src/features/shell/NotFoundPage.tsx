import { Link } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'

export function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-surface px-5 text-center">
      <span className="text-[21px] font-semibold tracking-[-0.04em] text-ink-900">Qgents</span>
      <p className="mt-6 font-mono text-[12px] tabular-nums tracking-[0.18em] text-ink-400">404</p>
      <h1 className="mt-2 text-[22px] font-semibold leading-tight tracking-[-0.02em] text-ink-900">
        页面未找到
      </h1>
      <p className="mt-2 max-w-[360px] text-[13px] leading-relaxed text-ink-500">
        你访问的地址不存在或已被移动，请返回项目列表继续工作。
      </p>
      <Link
        to="/projects"
        className="mt-6 inline-flex h-[34px] items-center gap-2 rounded-[8px] border border-line-strong bg-surface px-4 text-[13px] font-medium text-ink-700 shadow-xs transition-colors hover:bg-surface-soft hover:text-ink-900"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        返回项目
      </Link>
    </div>
  )
}
