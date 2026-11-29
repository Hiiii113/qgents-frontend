import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AgentRun } from '@/features/agent-runs'
import type { ChatMessage } from '@/types/chat'
import { DEFAULT_ACTIVITY, groupRunsByRoot, stoppableRuns } from './agentRunRows'
import { RunStopBar } from './RunStopBar'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function message(id: string, extra: Partial<ChatMessage> = {}): ChatMessage {
  return {
    id,
    groupId: 'g1',
    sequence: 1,
    type: 'TEXT',
    content: { text: `${id} 的正文` },
    senderId: '2',
    senderType: 'USER',
    senderName: '陈同学',
    createdAt: '2026-10-01T00:00:00Z',
    ...extra,
  }
}

function reply(id: string, rootRunId: string): ChatMessage {
  return message(id, {
    senderType: 'AGENT',
    senderId: '7',
    senderName: '小助手',
    clientMessageId: `qgent-reply:${rootRunId}`,
  })
}

function run(partial: Partial<AgentRun> & { runId: string }): AgentRun {
  return {
    parentRunId: null,
    rootRunId: partial.runId,
    projectId: 'p1',
    groupId: 'g1',
    agentId: '7',
    triggerMessageId: 'm1',
    status: 'RUNNING',
    round: 1,
    segments: [],
    activity: DEFAULT_ACTIVITY,
    result: null,
    lastSeq: 0,
    revision: 1,
    createdAt: '2026-10-01T00:00:00Z',
    ...partial,
  }
}

const names = new Map([
  ['7', '小助手'],
  ['8', '数据助手'],
])

function bar(
  messages: ChatMessage[],
  runs: AgentRun[],
  options: { stoppingTriggerId?: string; canStop?: (item: ChatMessage) => boolean } = {},
) {
  const stoppable = stoppableRuns(
    messages,
    groupRunsByRoot(runs),
    options.canStop ?? (() => true),
    names,
  )
  const onStop = vi.fn()
  const view = render(
    <RunStopBar runs={stoppable} stoppingTriggerId={options.stoppingTriggerId} onStop={onStop} />,
  )
  return { ...view, onStop }
}

describe('RunStopBar 输入坞停止条', () => {
  it('运行中列出一个停止按钮，点击回传触发消息', () => {
    const trigger = message('m1')
    const { onStop } = bar([trigger], [run({ runId: '9001' })])
    fireEvent.click(screen.getByRole('button', { name: '停止 小助手 的运行' }))
    expect(onStop).toHaveBeenCalledTimes(1)
    expect(onStop.mock.calls[0][0].id).toBe('m1')
  })

  it('子运行跟着根运行一起停，整组只出一个按钮', () => {
    bar(
      [message('m1')],
      [
        run({ runId: '9001' }),
        run({ runId: '9002', rootRunId: '9001', parentRunId: '9001', agentId: '8' }),
      ],
    )
    expect(screen.getAllByRole('button', { name: /停止/ })).toHaveLength(1)
  })

  it('正在停止时按钮禁用并显示停止中', () => {
    bar([message('m1')], [run({ runId: '9001', status: 'CANCELLING', activity: '正在停止…' })])
    const button = screen.getByRole('button', { name: '停止中：小助手' })
    expect(button).toBeDisabled()
    expect(button).toHaveTextContent('停止中')
  })

  it('终态运行不再出现停止按钮', () => {
    bar([message('m1')], [run({ runId: '9001', status: 'SUCCEEDED', activity: null })])
    expect(screen.queryByRole('button', { name: /停止/ })).toBeNull()
  })

  it('最终消息已落库的根运行不再出现停止按钮', () => {
    bar([message('m1'), reply('r1', '9001')], [run({ runId: '9001' })])
    expect(screen.queryByRole('button', { name: /停止/ })).toBeNull()
  })

  it('没有停止权限时不出现停止按钮', () => {
    bar([message('m1')], [run({ runId: '9001' })], { canStop: () => false })
    expect(screen.queryByRole('button', { name: /停止/ })).toBeNull()
  })

  it('多个 Agent 同时运行时各给一个按钮，按 Agent 名字区分', () => {
    bar(
      [message('m1'), message('m2')],
      [
        run({ runId: '9001', triggerMessageId: 'm1' }),
        run({ runId: '9010', rootRunId: '9010', triggerMessageId: 'm2', agentId: '8' }),
      ],
    )
    expect(screen.getByRole('button', { name: '停止 小助手 的运行' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '停止 数据助手 的运行' })).toBeInTheDocument()
  })
})
