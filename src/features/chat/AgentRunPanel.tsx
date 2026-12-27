import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  Circle,
  FolderGit2,
  Loader2,
  Square,
  X,
  XCircle,
} from 'lucide-react'
import { useState } from 'react'
import {
  type AgentPlan,
  type AgentRun,
  canStopRun,
  type ExecutionStep,
  getRunSummary,
  isRunActive,
} from '@/entities/runs'
import { cn } from '@/shared/lib/cn'
import { formatRelativeTime } from '@/shared/lib/format'
import {
  Avatar,
  Button,
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTrigger,
  Tag,
  type TagTone,
} from '@/shared/ui'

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

const STATUS_META: Record<AgentRun['status'], { label: string; tone: TagTone; dotClass: string }> =
  {
    RUNNING: { label: '运行中', tone: 'mark', dotClass: 'bg-mark animate-pulse' },
    CANCELLING: { label: '停止中', tone: 'wait', dotClass: 'bg-wait animate-pulse' },
    SUCCEEDED: { label: '已完成', tone: 'ok', dotClass: 'bg-ok' },
    CANCELLED: { label: '已停止', tone: 'neutral', dotClass: 'bg-ink-300' },
    FAILED: { label: '失败', tone: 'danger', dotClass: 'bg-danger' },
  }

function StepStatusIcon({ status }: { status: ExecutionStep['status'] }) {
  if (status === 'RUNNING') {
    return (
      <Loader2 className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin text-mark" aria-hidden="true" />
    )
  }
  if (status === 'SUCCEEDED') {
    return <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ok" aria-hidden="true" />
  }
  if (status === 'UNKNOWN') {
    return <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-400" aria-hidden="true" />
  }
  if (status === 'CANCELLED') {
    return <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-400" aria-hidden="true" />
  }
  return <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-danger" aria-hidden="true" />
}

function getCollapsedStepSummary(
  run: AgentRun,
  active: boolean,
): { status: ExecutionStep['status']; text: string; fromSubagent?: boolean } {
  const runningStep = [...run.steps].reverse().find((s) => s.status === 'RUNNING')
  if (runningStep) {
    return {
      status: 'RUNNING',
      text: runningStep.summary,
      fromSubagent: runningStep.fromSubagent,
    }
  }
  if (active) {
    return {
      status: 'RUNNING',
      text: getRunSummary(run),
    }
  }
  const lastStep = run.steps.at(-1)
  if (lastStep) {
    return {
      status: lastStep.status,
      text: lastStep.summary,
      fromSubagent: lastStep.fromSubagent,
    }
  }
  return {
    status: run.status === 'SUCCEEDED' ? 'SUCCEEDED' : 'UNKNOWN',
    text: run.activity || STATUS_META[run.status].label,
  }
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
  const [stepsExpanded, setStepsExpanded] = useState(false)
  const [runPickerOpen, setRunPickerOpen] = useState(false)

  const statusInfo = selectedRun ? STATUS_META[selectedRun.status] : null
  const active = selectedRun ? isRunActive(selectedRun.status) : false
  const stoppable = selectedRun ? canStopRun(selectedRun, currentUserId, isProjectAdmin) : false
  const stopping = selectedRun
    ? stoppingRunIds.has(selectedRun.runId) || selectedRun.status === 'CANCELLING'
    : false
  const hasPlan = Boolean(plan && plan.steps.length > 0)
  const hasSteps = Boolean(selectedRun && selectedRun.steps.length > 0)
  const completedStepsCount = selectedRun
    ? selectedRun.steps.filter((s) => s.status === 'SUCCEEDED').length
    : 0
  const collapsedSummary =
    selectedRun && hasSteps ? getCollapsedStepSummary(selectedRun, active) : null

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
            <p className="text-[11px] text-ink-400">{hasPlan ? '计划与运行轨迹' : '运行轨迹'}</p>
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

      <div className="flex-1 space-y-3.5 overflow-y-auto p-4">
        {hasPlan && plan ? (
          <section
            aria-label="计划清单"
            className="rounded-[10px] border border-line bg-surface p-3.5"
          >
            <div className="mb-2.5 flex items-center justify-between">
              <p className="text-[12px] font-semibold text-ink-900">计划清单</p>
              {plan.totalCount > 0 ? (
                <span className="font-mono text-[11px] text-ink-400 tabular-nums">
                  {plan.completedCount}/{plan.totalCount}
                </span>
              ) : null}
            </div>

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
                  ) : step.status === 'CANCELLED' || step.status === 'SKIPPED' ? (
                    <XCircle
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-400"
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
                      step.status === 'COMPLETED' ||
                        step.status === 'CANCELLED' ||
                        step.status === 'SKIPPED'
                        ? 'text-ink-400 line-through'
                        : 'text-ink-700',
                    )}
                  >
                    {step.content}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {runs.length > 1 && selectedRun ? (
          <Popover open={runPickerOpen} onOpenChange={setRunPickerOpen}>
            <PopoverTrigger asChild>
              <button
                type="button"
                aria-label="切换近期运行"
                className="flex h-[34px] w-full items-center justify-between gap-2 rounded-[8px] border border-line bg-surface px-3 text-left text-[12px] transition-colors hover:border-line-strong hover:bg-surface-elevated"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className={cn(
                      'h-2 w-2 shrink-0 rounded-full',
                      STATUS_META[selectedRun.status].dotClass,
                    )}
                    aria-hidden="true"
                  />
                  <span className="truncate font-medium text-ink-900">
                    {selectedRun.agentName || 'Agent'}
                  </span>
                  <span className="shrink-0 text-ink-400">
                    · {STATUS_META[selectedRun.status].label}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-1.5 font-mono text-[11px] text-ink-400 tabular-nums">
                  <span>{formatRelativeTime(selectedRun.createdAt)}</span>
                  <ChevronsUpDown className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-[308px] p-1">
              <p className="px-2 py-1 text-[11px] font-medium text-ink-400">
                近期运行（最近 {runs.length} 次）
              </p>
              <div className="max-h-[260px] space-y-0.5 overflow-y-auto">
                {runs.map((run) => {
                  const selected = run.runId === selectedRun.runId
                  const meta = STATUS_META[run.status]
                  const runSummary = isRunActive(run.status)
                    ? getRunSummary(run)
                    : run.activity || run.steps.at(-1)?.summary || ''
                  return (
                    <PopoverClose key={run.runId} asChild>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectRun(run)
                          setRunPickerOpen(false)
                        }}
                        className={cn(
                          'flex w-full items-start gap-2 rounded-[7px] px-2 py-1.5 text-left transition-colors',
                          selected
                            ? 'bg-mark-soft text-mark-strong'
                            : 'text-ink-700 hover:bg-surface-soft hover:text-ink-900',
                        )}
                      >
                        <span
                          className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', meta.dotClass)}
                          aria-hidden="true"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2 text-[12px]">
                            <span className="truncate font-medium text-ink-900">
                              {run.agentName || 'Agent'} · {meta.label}
                            </span>
                            <span className="shrink-0 font-mono text-[11px] text-ink-400 tabular-nums">
                              {formatRelativeTime(run.createdAt)}
                            </span>
                          </div>
                          {runSummary ? (
                            <p className="mt-0.5 truncate text-[11px] text-ink-400">{runSummary}</p>
                          ) : null}
                        </div>
                        {selected ? (
                          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        ) : null}
                      </button>
                    </PopoverClose>
                  )
                })}
              </div>
            </PopoverContent>
          </Popover>
        ) : null}

        {selectedRun ? (
          <section
            aria-label="本次运行概览"
            className="space-y-3 rounded-[10px] border border-line bg-surface p-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              {statusInfo ? <Tag tone={statusInfo.tone}>{statusInfo.label}</Tag> : null}
              <span className="font-mono text-[11px] text-ink-400 tabular-nums">
                {formatRelativeTime(selectedRun.createdAt)}
              </span>
            </div>

            {!hasSteps && (active || selectedRun.activity) ? (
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
          </section>
        ) : null}

        {selectedRun && hasSteps ? (
          <section
            aria-label="执行步骤"
            className="rounded-[10px] border border-line bg-surface p-3.5"
          >
            <button
              type="button"
              aria-expanded={stepsExpanded}
              onClick={() => setStepsExpanded((v) => !v)}
              className="flex w-full items-center justify-between gap-2 text-left"
            >
              <span className="flex items-center gap-1.5 text-[12px] font-semibold text-ink-900">
                {stepsExpanded ? (
                  <ChevronDown className="h-3.5 w-3.5 text-ink-400" aria-hidden="true" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 text-ink-400" aria-hidden="true" />
                )}
                <span>执行步骤</span>
              </span>
              <span className="font-mono text-[11px] text-ink-400 tabular-nums">
                {active
                  ? `${completedStepsCount}/${selectedRun.steps.length}`
                  : `共 ${selectedRun.steps.length} 步`}
              </span>
            </button>

            {stepsExpanded ? (
              <ol className="mt-2.5 space-y-2 border-t border-line pt-2.5">
                {selectedRun.steps.map((step) => (
                  <li key={step.stepId} className="flex items-start gap-2 text-[12px]">
                    <StepStatusIcon status={step.status} />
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
            ) : collapsedSummary ? (
              <div className="mt-2 flex items-start gap-2 border-t border-line pt-2 text-[12px]">
                <StepStatusIcon status={collapsedSummary.status} />
                <div className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-ink-700">{collapsedSummary.text}</span>
                  {collapsedSummary.fromSubagent ? (
                    <Tag tone="neutral" className="ml-1.5 h-[18px] px-1.5 text-[10px]">
                      子 Agent
                    </Tag>
                  ) : null}
                </div>
              </div>
            ) : null}
          </section>
        ) : null}
      </div>
    </aside>
  )
}
