import { ChevronDown, Square } from 'lucide-react'
import { useState } from 'react'
import { type AgentRun, canStopRun, getRunSummary } from '@/entities/runs'
import { cn } from '@/shared/lib/cn'

export interface RunStopBarProps {
  runs: AgentRun[]
  selectedRunId?: string | null
  currentUserId?: string | null
  isProjectAdmin?: boolean
  stoppingRunIds: ReadonlySet<string>
  onSelect: (run: AgentRun) => void
  onStop: (run: AgentRun) => void
}

function PulseBeacon() {
  return (
    <span className="relative inline-grid h-3 w-3 shrink-0 place-items-center" aria-hidden="true">
      <span className="absolute h-3 w-3 animate-ping rounded-full bg-mark/25" />
      <span className="relative h-1.5 w-1.5 rounded-full bg-mark" />
    </span>
  )
}

export function RunStopBar({
  runs,
  selectedRunId,
  currentUserId,
  isProjectAdmin,
  stoppingRunIds,
  onSelect,
  onStop,
}: RunStopBarProps) {
  const [expanded, setExpanded] = useState(false)
  if (runs.length === 0) return null

  const first = runs[0]
  if (!first) return null

  const showList = runs.length === 1 || expanded

  return (
    <section
      aria-label="Agent 工作状态"
      className="mb-2.5 overflow-hidden rounded-[10px] border border-mark-line bg-surface-soft"
    >
      {runs.length > 1 ? (
        <div className="flex items-center justify-between border-b border-line px-3 py-1.5">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="flex items-center gap-2 text-[12px] font-medium text-ink-700 hover:text-ink-900"
          >
            <PulseBeacon />
            <span className="tabular-nums">{runs.length} 个 Agent 正在运行</span>
            <ChevronDown
              className={cn(
                'h-3.5 w-3.5 text-ink-400 transition-transform',
                expanded && 'rotate-180',
              )}
              aria-hidden="true"
            />
          </button>
          <button
            type="button"
            onClick={() => onSelect(first)}
            className="text-[12px] text-mark hover:text-mark-strong"
          >
            查看详情
          </button>
        </div>
      ) : null}

      {showList ? (
        <div className="divide-y divide-line">
          {runs.map((run) => {
            const stopping = stoppingRunIds.has(run.runId) || run.status === 'CANCELLING'
            const selected = selectedRunId === run.runId
            const summary = getRunSummary(run)
            const stoppable = canStopRun(run, currentUserId, isProjectAdmin)

            return (
              <div
                key={run.runId}
                className={cn(
                  'flex items-center gap-2 px-3 py-1.5 transition-colors',
                  selected && 'bg-mark-soft/70',
                )}
              >
                <button
                  type="button"
                  onClick={() => onSelect(run)}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                >
                  {runs.length === 1 ? <PulseBeacon /> : null}
                  <span className="shrink-0 text-[13px] font-semibold text-ink-900">
                    {run.agentName}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[12px] text-ink-500">
                    {summary}
                  </span>
                  {run.planAdopted && run.planTotalCount > 0 ? (
                    <span className="shrink-0 font-mono text-[11px] text-ink-400 tabular-nums">
                      {run.planCompletedCount}/{run.planTotalCount}
                    </span>
                  ) : null}
                </button>

                {stoppable ? (
                  <button
                    type="button"
                    disabled={stopping}
                    onClick={() => onStop(run)}
                    aria-label={`停止 ${run.agentName} 的运行`}
                    className="inline-flex h-6 shrink-0 items-center gap-1 rounded-full border border-line-strong bg-surface px-2.5 text-[12px] font-medium text-ink-700 transition-colors hover:border-danger hover:bg-danger-soft hover:text-danger disabled:opacity-50"
                  >
                    <Square className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                    {stopping ? '停止中' : '停止'}
                  </button>
                ) : null}
              </div>
            )
          })}
        </div>
      ) : null}
    </section>
  )
}
