import { useEffect, useState } from 'react'
import type {
  AgentPlan,
  AgentRun,
  ExecutionStepStatus,
  PlanStep,
  PlanStepStatus,
} from '@/features/agent-runs'
import { Avatar, Button, Icon, IconButton, Skeleton, Tag } from '@/components/ui'
import type { AgentPlanTarget } from './agentRunRows'

interface Props {
  agent: AgentPlanTarget
  /** 当前活跃根运行；运行结束或从空闲 Agent 打开时为 null（仅显示当前计划）。 */
  activeRun: AgentRun | null
  plan: AgentPlan | null
  planLoading?: boolean
  planError?: string | null
  onRetryPlan?: () => void
  canStop?: boolean
  stopping?: boolean
  onStop?: (run: AgentRun) => void
  onClose: () => void
}

function formatElapsed(createdAt: string, nowMs: number): string {
  const startedMs = Date.parse(createdAt)
  if (Number.isNaN(startedMs)) return '0s'
  const totalSeconds = Math.max(0, Math.floor((nowMs - startedMs) / 1000))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  if (minutes === 0) return `${seconds}s`
  const hours = Math.floor(minutes / 60)
  const remMinutes = minutes % 60
  if (hours === 0) return `${minutes}m ${String(seconds).padStart(2, '0')}s`
  return `${hours}h ${String(remMinutes).padStart(2, '0')}m`
}

function useElapsedLabel(createdAt: string | null): string | null {
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    if (!createdAt) return
    setNowMs(Date.now())
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [createdAt])

  return createdAt ? formatElapsed(createdAt, nowMs) : null
}

function planStatusLabel(status: PlanStepStatus): string {
  if (status === 'COMPLETED') return '已完成'
  if (status === 'IN_PROGRESS') return '执行中'
  return '待执行'
}

function stepStatusLabel(status: ExecutionStepStatus): string {
  if (status === 'RUNNING') return '执行中'
  if (status === 'SUCCEEDED') return '成功'
  if (status === 'FAILED') return '失败'
  if (status === 'CANCELLED') return '已取消'
  return '未知'
}

function PlanStepMarker({ status }: { status: PlanStepStatus }) {
  const label = planStatusLabel(status)
  if (status === 'COMPLETED') {
    return (
      <span className="plan-step__icon plan-step__icon--completed" aria-label={label} title={label}>
        <Icon name="check" size={13} />
      </span>
    )
  }
  if (status === 'IN_PROGRESS') {
    return (
      <span className="plan-step__icon plan-step__icon--progress" aria-label={label} title={label}>
        <span className="plan-step__dot" />
      </span>
    )
  }
  return (
    <span className="plan-step__icon plan-step__icon--pending" aria-label={label} title={label}>
      <span className="plan-step__ring" />
    </span>
  )
}

function ExecutionStepMarker({ status }: { status: ExecutionStepStatus }) {
  const label = stepStatusLabel(status)
  if (status === 'RUNNING') {
    return (
      <span className="step-icon step-icon--running" aria-label={label} title={label}>
        <span className="step-icon__spinner" />
      </span>
    )
  }
  if (status === 'SUCCEEDED') {
    return (
      <span className="step-icon step-icon--succeeded" aria-label={label} title={label}>
        <Icon name="check" size={13} />
      </span>
    )
  }
  if (status === 'FAILED') {
    return (
      <span className="step-icon step-icon--failed" aria-label={label} title={label}>
        <Icon name="close" size={13} />
      </span>
    )
  }
  return (
    <span
      className={`step-icon step-icon--${status === 'CANCELLED' ? 'cancelled' : 'unknown'}`}
      aria-label={label}
      title={label}
    >
      <span className="step-icon__neutral" />
    </span>
  )
}

function PlanStepList({ steps }: { steps: PlanStep[] }) {
  return (
    <ol className="run-plan__list">
      {steps.map((step, index) => (
        <li
          key={`${index}-${step.content}`}
          className={`plan-step plan-step--${step.status.toLowerCase()}`}
          data-plan-status={step.status}
        >
          <PlanStepMarker status={step.status} />
          <span className="plan-step__content">{step.content}</span>
        </li>
      ))}
    </ol>
  )
}

/**
 * 右侧运行与计划面板（Topic 与私聊共用）：
 * - 运行中：展示 Agent、实时耗时、实际工作区（未使用时不虚构）、计划（非空时展示）和不可展开的执行步骤；
 * - 结束后 / 空闲入口打开：仅保留该 Agent 当前计划（空计划显示空态），不再展示工作区、耗时或执行记录。
 */
export function AgentRunPanel({
  agent,
  activeRun,
  plan,
  planLoading = false,
  planError = null,
  onRetryPlan,
  canStop = false,
  stopping = false,
  onStop,
  onClose,
}: Props) {
  const elapsed = useElapsedLabel(activeRun?.createdAt ?? null)
  const isStopping = Boolean(activeRun && (stopping || activeRun.status === 'CANCELLING'))
  const planSteps = plan?.steps ?? []
  const completedCount = plan?.completedCount ?? planSteps.filter((step) => step.status === 'COMPLETED').length
  const totalCount = plan?.totalCount ?? planSteps.length

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (document.querySelector('dialog[open]')) return
      onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <aside
      id="agent-run-panel"
      className="sidepanel run-panel is-open"
      aria-label={activeRun ? `${agent.agentName} 运行详情` : `${agent.agentName} 的计划`}
    >
      <header className="sidepanel__head run-panel__head">
        <div className="run-panel__agent">
          <Avatar
            name={agent.agentName}
            src={agent.agentAvatarUrl}
            type="agent"
            size="sm"
          />
          <div className="run-panel__identity">
            <p className="sidepanel__title od-truncate">{agent.agentName}</p>
            <div className="run-panel__meta">
              {activeRun ? (
                <>
                  <Tag tone={isStopping ? 'wait' : 'ok'}>
                    {isStopping ? '停止中' : '运行中'}
                  </Tag>
                  {elapsed ? (
                    <span className="run-panel__elapsed mono" aria-label={`耗时 ${elapsed}`}>
                      {elapsed}
                    </span>
                  ) : null}
                </>
              ) : (
                <span className="meta">当前计划</span>
              )}
            </div>
          </div>
        </div>
        <div className="run-panel__actions">
          {activeRun && canStop && onStop ? (
            <Button
              variant="quiet"
              size="sm"
              className="runstop__button"
              icon={<Icon name="stop" size={11} aria-hidden />}
              aria-label={isStopping ? `停止中：${agent.agentName}` : `停止 ${agent.agentName} 的运行`}
              disabled={isStopping}
              onClick={() => onStop(activeRun)}
            >
              {isStopping ? '停止中' : '停止'}
            </Button>
          ) : null}
          <IconButton label="关闭面板" square onClick={onClose}>
            <Icon name="close" size={18} />
          </IconButton>
        </div>
      </header>

      <div className="run-panel__body">
        {activeRun ? (
          <>
            {activeRun.workspace ? (
              <section className="run-panel__section" aria-label="工作区">
                <p className="run-panel__label">工作区</p>
                <div className="run-panel__workspace">
                  <Icon name="repo" size={15} />
                  <span className="od-truncate">{activeRun.workspace.name}</span>
                </div>
              </section>
            ) : null}

            {planSteps.length > 0 ? (
              <section className="run-panel__section" aria-label="计划">
                <div className="run-panel__section-head">
                  <p className="run-panel__label">计划</p>
                  <span className="run-panel__count mono">
                    {completedCount}/{totalCount}
                  </span>
                </div>
                <PlanStepList steps={planSteps} />
              </section>
            ) : null}

            <section className="run-panel__section" aria-label="执行步骤">
              <div className="run-panel__section-head">
                <p className="run-panel__label">执行步骤</p>
                {activeRun.steps.length > 0 ? (
                  <span className="run-panel__count mono">{activeRun.steps.length}</span>
                ) : null}
              </div>
              {activeRun.steps.length > 0 ? (
                <ul className="run-steps">
                  {activeRun.steps.map((step) => (
                    <li
                      key={step.stepId}
                      className={`run-step run-step--${step.status.toLowerCase()}`}
                      data-step-id={step.stepId}
                      data-step-status={step.status}
                    >
                      <ExecutionStepMarker status={step.status} />
                      <span className="run-step__summary">{step.summary}</span>
                      {step.fromSubagent ? (
                        <span className="run-step__subagent">子 Agent</span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="run-panel__hint">正在准备执行…</p>
              )}
            </section>
          </>
        ) : (
          <section className="run-panel__section" aria-label="计划">
            <div className="run-panel__section-head">
              <p className="run-panel__label">计划</p>
              {planSteps.length > 0 ? (
                <span className="run-panel__count mono">
                  {completedCount}/{totalCount}
                </span>
              ) : null}
            </div>
            {planLoading && !plan ? (
              <Skeleton rows={3} />
            ) : planError && !plan ? (
              <div className="err-block">
                <p className="err">{planError}</p>
                {onRetryPlan ? (
                  <Button
                    variant="link"
                    size="sm"
                    onClick={onRetryPlan}
                    icon={<Icon name="refresh" size={15} />}
                  >
                    重试
                  </Button>
                ) : null}
              </div>
            ) : planSteps.length > 0 ? (
              <PlanStepList steps={planSteps} />
            ) : (
              <div className="run-panel__empty">
                <p className="run-panel__empty-title">暂无计划</p>
                <p className="meta">该 Agent 在当前会话尚未创建或已清空计划。</p>
              </div>
            )}
          </section>
        )}
      </div>
    </aside>
  )
}
