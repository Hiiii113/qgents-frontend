import { Button, Icon } from '@/components/ui'
import type { ChatMessage } from '@/types/chat'
import type { StoppableRun } from './agentRunRows'

interface Props {
  /** stoppableRuns 的结果：只有还在跑、且自己有权停止的根运行会列出来。 */
  runs: StoppableRun[]
  /** 正在停止的触发消息 ID：点击后到状态回落之前按钮保持禁用。 */
  stoppingTriggerId?: string
  onStop: (item: ChatMessage) => void
}

/**
 * 输入坞上方的停止条：运行中的根运行钉在输入框旁边，
 * 不再跟着对话流上下移动，滚到历史里也能一眼叫停。
 * 一个 Agent 一个按钮，子 Agent 跟着根运行一起停，不重复给按钮。
 */
export function RunStopBar({ runs, stoppingTriggerId, onStop }: Props) {
  if (!runs.length) return null
  return (
    <div className="runstop" role="group" aria-label="正在运行的 Agent">
      {runs.map(({ group, trigger, agentName }) => {
        const stopping =
          stoppingTriggerId === trigger.id ||
          group.runs.some((run) => run.status === 'CANCELLING')
        const label = stopping ? `停止中：${agentName}` : `停止 ${agentName} 的运行`
        return (
          <Button
            key={group.rootRunId}
            variant="quiet"
            size="sm"
            className="runstop__button"
            icon={<Icon name="stop" size={11} aria-hidden />}
            aria-label={label}
            title={label}
            disabled={stopping}
            onClick={() => onStop(trigger)}
          >
            {stopping ? '停止中' : '停止'}
          </Button>
        )
      })}
    </div>
  )
}
