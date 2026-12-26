import { CheckCircle2, Circle, FolderGit2, Loader2, Square, X, XCircle } from 'lucide-react'
import {
  type AgentPlan,
  type AgentRun,
  canStopRun,
  getRunSummary,
  isRunActive,
} from '@/entities/runs'
import { cn } from '@/shared/lib/cn'
import { formatRelativeTime } from '@/shared/lib/format'
import { Avatar, Button, Tag, type TagTone } from '@/shared/ui'

export interface AgentRunPanelProps {
  runs: AgentRun[]
  selectedRun: AgentRun | null
  plan: AgentPlan | null
  currentUserId?: string | null
  isProjectAdmin?: boolean
  stoppingRunIds: ReadonlySet<string>
  onSelectRun: (run: AgentRun) => void
  onStopRun: (run: AgentRun) => void
  onClose: () => void
}

const STATUS_META: Record<AgentRun['status'], { label: string; tone: TagTone }> = {
  RUNNING: { label: '运行中', tone: 'mark' },
  CANCELLING: { label: '停止中', tone: 'wait' },
  SUCCEEDED: { label: '已完成', tone: 'ok' },
  CANCELLED: { label: '已停止', tone: 'neutral' },
  FAILED: { label: '失败', tone: 'danger' },
}

export function AgentRunPanel({
  runs,
  selectedRun,
  plan,
  currentUserId,
  isProjectAdmin,
  stoppingRunIds,
  onSelectRun,
  onStopRun,
  onClose,
}: AgentRunPanelProps) {
  const statusInfo = selectedRun ? STATUS_META[selectedRun.status] : null
  const active = selectedRun ? isRunActive(selectedRun.status) : false
  const stoppable = selectedRun ? canStopRun(selectedRun, currentUserId, isProjectAdmin) : false
  const stopping = selectedRun
    ? stoppingRunIds.has(selectedRun.runId) || selectedRun.status === 'CANCELLING'
    : false

  return (
    <aside
      aria-label="Agent 运行与计划"
      className="flex h-full w-full max-w-[340px] shrink-0 flex-col border-l border-line bg-surface-soft xl:w-[340px]"
    >
      <div className="flex h-[52px] shrink-0 items-center justify-between border-b border-line bg-surface px-4">
        <div className="flex min-w-0 items-center gap-2">
          <Avatar
            name={selectedRun?.agentName ?? plan?.agentName ?? 'Agent'}
            src={selectedRun?.agentAvatarUrl ?? plan?.agentAvatarUrl}
            size="sm"
            isAgent
          />
          <div className="min-w-0">
            <p className="truncate text-[14px] font-semibold text-ink-900">
              {selectedRun?.agentName ?? plan?.agentName ?? 'Agent 详情'}
            </p>
            <p className="text-[11px] text-ink-400">运行轨迹与计划</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭运行详情面板"
          className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-ink-400 hover:bg-surface-sunken hover:text-ink-900"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {runs.length > 1 ? (
          <div>
            <p className="mb-1.5 text-[11px] font-medium text-ink-400">近期运行</p>
            <div className="flex flex-wrap gap-1.5">
              {runs.slice(0, 8).map((run) => (
                <button
                  key={run.runId}
                  type="button"
                  onClick={() => onSelectRun(run)}
                  className={cn(
                    'rounded-[6px] border px-2 py-1 font-mono text-[11px] transition-colors tabular-nums',
                    selectedRun?.runId === run.runId
                      ? 'border-mark-line bg-mark-soft text-mark-strong'
                      : 'border-line bg-surface text-ink-500 hover:text-ink-900',
                  )}
                >
                  #{run.runId.slice(-4)} · {STATUS_META[run.status].label}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {selectedRun ? (
          <div className="space-y-3 rounded-[10px] border border-line bg-surface p-3.5">
            <div className="flex items-center justify-between gap-2">
              {statusInfo ? <Tag tone={statusInfo.tone}>{statusInfo.label}</Tag> : null}
              <span className="font-mono text-[11px] text-ink-400 tabular-nums">
                {formatRelativeTime(selectedRun.createdAt)}
              </span>
            </div>

            {active || selectedRun.activity ? (
              <p className="text-[13px] text-ink-700">
                {active ? getRunSummary(selectedRun) : selectedRun.activity}
              </p>
            ) : null}

            {selectedRun.workspace ? (
              <div className="flex items-center gap-1.5 rounded-[7px] bg-surface-soft px-2.5 py-1.5 text-[12px] text-ink-700">
                <FolderGit2 className="h-3.5 w-3.5 shrink-0 text-ink-400" aria-hidden="true" />
                <span className="truncate">{selectedRun.workspace.name}</span>
              </div>
            ) : null}

            <div className="grid grid-cols-3 gap-2 border-t border-line pt-2.5 text-center">
              <div>
                <p className="font-mono text-[13px] font-semibold text-ink-900 tabular-nums">
                  {selectedRun.rounds || selectedRun.round || 0}
                </p>
                <p className="text-[11px] text-ink-400">轮次</p>
              </div>
              <div>
                <p className="font-mono text-[13px] font-semibold text-ink-900 tabular-nums">
                  {selectedRun.promptTokens.toLocaleString()}
                </p>
                <p className="text-[11px] text-ink-400">Tokens</p>
              </div>
              <div>
                <p className="font-mono text-[13px] font-semibold text-ink-900 tabular-nums">
                  {Math.round(selectedRun.cacheHitRate * 100)}%
                </p>
                <p className="text-[11px] text-ink-400">缓存命中</p>
              </div>
            </div>

            {active && stoppable ? (
              <Button
                variant="danger"
                size="sm"
                className="w-full justify-center"
                leadingIcon={<Square className="h-3 w-3 fill-current" aria-hidden="true" />}
                disabled={stopping}
                onClick={() => onStopRun(selectedRun)}
              >
                {stopping ? '正在停止运行…' : '停止本次运行'}
              </Button>
            ) : null}
          </div>
        ) : null}

        {selectedRun && selectedRun.steps.length > 0 ? (
          <div className="rounded-[10px] border border-line bg-surface p-3.5">
            <p className="mb-2.5 text-[12px] font-semibold text-ink-900">执行步骤</p>
            <ol className="space-y-2">
              {selectedRun.steps.map((step) => (
                <li key={step.stepId} className="flex items-start gap-2 text-[12px]">
                  {step.status === 'RUNNING' ? (
                    <Loader2
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin text-mark"
                      aria-hidden="true"
                    />
                  ) : step.status === 'SUCCEEDED' ? (
                    <CheckCircle2
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ok"
                      aria-hidden="true"
                    />
                  ) : step.status === 'UNKNOWN' ? (
                    <Circle
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-400"
                      aria-hidden="true"
                    />
                  ) : step.status === 'CANCELLED' ? (
                    <XCircle
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-400"
                      aria-hidden="true"
                    />
                  ) : (
                    <XCircle
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-danger"
                      aria-hidden="true"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <span className="text-ink-700">{step.summary}</span>
                    {step.fromSubagent ? (
                      <Tag tone="neutral" className="ml-1.5 h-[18px] px-1.5 text-[10px]">
                        子 Agent
                      </Tag>
                    ) : null}
                  </div>
                </li>
              ))}
            </ol>
          </div>
        ) : null}

        <div className="rounded-[10px] border border-line bg-surface p-3.5">
          <div className="mb-2.5 flex items-center justify-between">
            <p className="text-[12px] font-semibold text-ink-900">Agent 计划（Plan）</p>
            {plan && plan.totalCount > 0 ? (
              <span className="font-mono text-[11px] text-ink-400 tabular-nums">
                {plan.completedCount}/{plan.totalCount}
              </span>
            ) : null}
          </div>

          {!plan || plan.steps.length === 0 ? (
            <p className="text-[12px] text-ink-400">该 Agent 在当前会话中尚未维护计划清单。</p>
          ) : (
            <ul className="space-y-2">
              {plan.steps.map((step, index) => (
                <li
                  key={step.id ?? `${index}-${step.content}`}
                  className="flex items-start gap-2 text-[12px]"
                >
                  {step.status === 'COMPLETED' ? (
                    <CheckCircle2
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ok"
                      aria-hidden="true"
                    />
                  ) : step.status === 'IN_PROGRESS' ? (
                    <Loader2
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin text-mark"
                      aria-hidden="true"
                    />
                  ) : (
                    <Circle
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-300"
                      aria-hidden="true"
                    />
                  )}
                  <span
                    className={cn(
                      'min-w-0 flex-1',
                      step.status === 'COMPLETED' ? 'text-ink-400 line-through' : 'text-ink-700',
                    )}
                  >
                    {step.content}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </aside>
  )
}
