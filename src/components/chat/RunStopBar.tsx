import { useEffect, useState } from 'react'
import { Button, Icon } from '@/components/ui'
import type { AgentRun } from '@/features/agent-runs'
import type { WorkBarRun } from './agentRunRows'

interface Props {
  /** 当前会话内仍在工作的根运行（全员可见，停止权限逐条独立判定）。 */
  runs: WorkBarRun[]
  /** 右侧面板当前选中的运行 ID。 */
  selectedRunId?: string | null
  /** 正在发起停止请求的运行 ID。 */
  stoppingRunId?: string | null
  onSelect: (run: AgentRun) => void
  onStop: (run: AgentRun) => void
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
  onSelect: (run: AgentRun) => void
  onStop: (run: AgentRun) => void
}) {
  const { run, agentName, summary, progress, canStop } = item
  const stopLabel = stopping ? `停止中：${agentName}` : `停止 ${agentName} 的运行`
  return (
    <div
      className={`workbar__row${selected ? ' is-selected' : ''}${stopping ? ' is-stopping' : ''}`}
      data-run-id={run.runId}
    >
      <button
        type="button"
        className="workbar__main"
        aria-label={`查看 ${agentName} 运行详情`}
        aria-current={selected ? 'true' : undefined}
        onClick={() => onSelect(run)}
      >
        <span className="run-status__beacon" aria-hidden>
          <span className="run-status__core" />
        </span>
        <span className="workbar__agent">{agentName}</span>
        <span className="workbar__summary od-truncate">{summary}</span>
        {progress ? (
          <span className="workbar__progress mono" aria-label={`计划进度 ${progress.completed}/${progress.total}`}>
            {progress.completed}/{progress.total}
          </span>
        ) : null}
      </button>
      {canStop ? (
        <Button
          variant="quiet"
          size="sm"
          className="runstop__button"
          icon={<Icon name="stop" size={11} aria-hidden />}
          aria-label={stopLabel}
          title={stopLabel}
          disabled={stopping}
          onClick={() => onStop(run)}
        >
          {stopping ? '停止中' : '停止'}
        </Button>
      ) : null}
    </div>
  )
}

/**
 * 输入框上方工作状态条（复用停止条位置）：
 * - 1 条活跃根运行直接展示；
 * - 多条活跃根运行默认折叠显示数量与展开入口，展开后逐条列出并可切换右侧详情；
 * - 可见性面向所有会话成员，停止按钮按单条运行的停止权限独立展示。
 */
export function RunStopBar({ runs, selectedRunId, stoppingRunId, onSelect, onStop }: Props) {
  const [expanded, setExpanded] = useState(false)

  useEffect(() => {
    if (runs.length <= 1) setExpanded(false)
  }, [runs.length])

  if (!runs.length) return null

  if (runs.length === 1) {
    const only = runs[0]
    const stopping = stoppingRunId === only.run.runId || only.run.status === 'CANCELLING'
    return (
      <div className="workbar" role="region" aria-label="Agent 工作状态">
        <WorkBarRow
          item={only}
          selected={selectedRunId === only.run.runId}
          stopping={stopping}
          onSelect={onSelect}
          onStop={onStop}
        />
      </div>
    )
  }

  return (
    <div className="workbar workbar--multi" role="region" aria-label="Agent 工作状态">
      <button
        type="button"
        className="workbar__toggle"
        aria-expanded={expanded}
        onClick={() => setExpanded((current) => !current)}
      >
        <span className="run-status__beacon" aria-hidden>
          <span className="run-status__core" />
        </span>
        <span className="workbar__count">{runs.length} 个 Agent 正在工作</span>
        <span className="workbar__chevron">
          <span>{expanded ? '收起' : '展开'}</span>
          <Icon name="chevron" size={14} className={expanded ? 'is-flipped' : undefined} />
        </span>
      </button>
      {expanded ? (
        <div className="workbar__list">
          {runs.map((item) => {
            const stopping =
              stoppingRunId === item.run.runId || item.run.status === 'CANCELLING'
            return (
              <WorkBarRow
                key={item.run.runId}
                item={item}
                selected={selectedRunId === item.run.runId}
                stopping={stopping}
                onSelect={onSelect}
                onStop={onStop}
              />
            )
          })}
        </div>
      ) : null}
    </div>
  )
}
