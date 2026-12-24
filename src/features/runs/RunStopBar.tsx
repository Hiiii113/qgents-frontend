import { ChevronDown, Square } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useRunStreamStore } from '@/entities/runs'
import { cn } from '@/shared/lib/cn'

export interface WorkBarRun {
  runId: string
  agentName: string
}

export interface RunStopBarProps {
  runs: readonly WorkBarRun[]
  selectedRunId?: string | null
  stoppingRunIds?: ReadonlySet<string>
  onSelect: (runId: string) => void
  onStop: (runId: string) => void
}

function truncateSummary(value: string): string {
  const normalized = value.replace(/\s+/g, ' ').trim()
  if (normalized.length <= 72) return normalized
  return `${normalized.slice(0, 72)}…`
}

function RunBeacon() {
  return (
    <span className="relative inline-grid h-3 w-3 shrink-0 place-items-center" aria-hidden="true">
      <span className="absolute h-3 w-3 animate-ping rounded-full bg-mark/20" />
      <span className="relative h-1.5 w-1.5 rounded-full bg-mark shadow-[0_0_0_3px_var(--color-mark-soft)]" />
    </span>
  )
}

function RunActivity({ runId }: { runId: string }) {
  const summary = useRunStreamStore((state) => {
    const run = state.runs[runId]
    if (!run) return '正在运行…'
    const runningTool = run.tools.find((tool) => tool.status === 'running')
    if (runningTool) return `正在执行 ${runningTool.toolName}`
    const content = truncateSummary(run.content)
    if (content) return content
    if (run.reasoningContent.trim()) return '正在思考…'
    if (run.tools.length > 0) return `已完成 ${run.tools.length} 步`
    return '正在思考…'
  })

  return <span className="min-w-0 flex-1 truncate text-[13px] text-ink-500">{summary}</span>
}

function WorkBarRow({
  item,
  selected,
  stopping,
  onSelect,
  onStop,
}: {
  item: WorkBarRun
  selected: boolean
  stopping: boolean
  onSelect: (runId: string) => void
  onStop: (runId: string) => void
}) {
  const stopLabel = stopping ? `停止中：${item.agentName}` : `停止 ${item.agentName} 的运行`

  return (
    <div
      className={cn(
        'flex min-h-[38px] items-center gap-2 px-2.5 py-1 transition-colors',
        selected && 'bg-mark-soft',
      )}
    >
      <button
        type="button"
        onClick={() => onSelect(item.runId)}
        aria-label={`查看 ${item.agentName} 运行详情`}
        aria-current={selected ? 'true' : undefined}
        className="flex min-w-0 flex-1 items-center gap-2 rounded-[6px] px-1 py-1 text-left transition-colors hover:text-ink-900"
      >
        <RunBeacon />
        <span className="shrink-0 text-[13px] font-semibold text-ink-900">{item.agentName}</span>
        <RunActivity runId={item.runId} />
      </button>
      <button
        type="button"
        onClick={() => onStop(item.runId)}
        disabled={stopping}
        aria-label={stopLabel}
        title={stopLabel}
        className="inline-flex h-6 shrink-0 items-center gap-1 rounded-full border border-line-strong bg-surface px-2.5 text-[12px] font-medium text-ink-500 transition-colors hover:border-danger hover:bg-danger-soft hover:text-danger disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Square className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
        {stopping ? '停止中' : '停止'}
      </button>
    </div>
  )
}

export function RunStopBar({
  runs,
  selectedRunId,
  stoppingRunIds,
  onSelect,
  onStop,
}: RunStopBarProps) {
  const [expanded, setExpanded] = useState(false)

  useEffect(() => {
    if (runs.length <= 1) setExpanded(false)
  }, [runs.length])

  if (runs.length === 0) return null

  if (runs.length === 1) {
    const only = runs[0]
    if (!only) return null
    const selected = selectedRunId === only.runId
    return (
      <section
        aria-label="Agent 工作状态"
        className={cn(
          'mb-2 overflow-hidden rounded-[10px] border border-line bg-surface-soft',
          selected && 'bg-mark-soft',
        )}
      >
        <WorkBarRow
          item={only}
          selected={selected}
          stopping={stoppingRunIds?.has(only.runId) ?? false}
          onSelect={onSelect}
          onStop={onStop}
        />
      </section>
    )
  }

  return (
    <section
      aria-label="Agent 工作状态"
      className="mb-2 overflow-hidden rounded-[10px] border border-line bg-surface-soft"
    >
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((current) => !current)}
        className="flex min-h-[38px] w-full items-center gap-2 px-3 py-1.5 text-left text-[13px] font-medium text-ink-700 transition-colors hover:bg-surface-sunken"
      >
        <RunBeacon />
        <span className="min-w-0 flex-1 tabular-nums">{runs.length} 个 Agent 正在工作</span>
        <span className="inline-flex items-center gap-1 text-[12px] text-ink-400">
          {expanded ? '收起' : '展开'}
          <ChevronDown
            className={cn('h-3.5 w-3.5 transition-transform', expanded && 'rotate-180')}
            aria-hidden="true"
          />
        </span>
      </button>
      {expanded ? (
        <div className="flex flex-col border-t border-line">
          {runs.map((item) => (
            <WorkBarRow
              key={item.runId}
              item={item}
              selected={selectedRunId === item.runId}
              stopping={stoppingRunIds?.has(item.runId) ?? false}
              onSelect={onSelect}
              onStop={onStop}
            />
          ))}
        </div>
      ) : null}
    </section>
  )
}
