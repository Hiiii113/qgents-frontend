import { groupActivity, type RunGroup } from './agentRunRows'

/**
 * 进行中运行的一行轻量状态：呼吸灯 + 后端映射的活动文案。
 * 不做卡片、不列工具、不显示轮次；子 Agent 与根运行共用这一行。
 */
export function RunStatusLine({ group }: { group: RunGroup }) {
  const activity = groupActivity(group)
  if (!activity) return null
  const stopping = group.runs.some((run) => run.status === 'CANCELLING')
  return (
    <p
      className={`run-status${stopping ? ' run-status--stopping' : ''}`}
      role="status"
      aria-live="polite"
    >
      <span className="run-status__beacon" aria-hidden>
        <span className="run-status__core" />
      </span>
      <span className="run-status__text">{activity}</span>
    </p>
  )
}
