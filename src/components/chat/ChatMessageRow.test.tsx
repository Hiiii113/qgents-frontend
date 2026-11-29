import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AgentRun } from '@/features/agent-runs'
import type { ChatMessage } from '@/types/chat'
import { AgentRunRow, ChatMessageRow } from './ChatMessageRow'
import { DEFAULT_ACTIVITY, groupRunsByRoot } from './agentRunRows'

vi.mock('./LazyChatMarkdown', () => ({
  LazyChatMarkdown: ({ text }: { text: string }) => <div data-testid="markdown">{text}</div>,
}))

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
    senderType: 'USER',
    senderName: '陈同学',
    createdAt: '2026-10-01T00:00:00Z',
    ...extra,
  }
}

function reply(id: string, rootRunId: string, text = '最终回复'): ChatMessage {
  return message(id, {
    senderType: 'AGENT',
    senderName: '小助手',
    content: { text },
    clientMessageId: `qgent-reply:${rootRunId}`,
  })
}

function run(partial: Partial<AgentRun> & { runId: string; rootRunId?: string }): AgentRun {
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

const noop = () => undefined
const trigger = message('m1')

function rowProps(item: ChatMessage, extra: Partial<Parameters<typeof ChatMessageRow>[0]> = {}) {
  return {
    item,
    onReply: noop,
    onPreview: noop,
    onLocate: noop,
    ...extra,
  }
}

describe('ChatMessageRow 已落库消息', () => {
  it('Agent 最终消息只有正文，不再渲染运行卡、状态行或停止按钮', () => {
    const view = render(<ChatMessageRow {...rowProps(reply('r1', '9001'))} />)
    const article = view.container.querySelector('.msg--agent')
    expect(article).not.toBeNull()
    expect(article).toHaveAttribute('aria-label', '小助手的消息')
    expect(article?.querySelector('.avatar--agent')).not.toBeNull()
    expect(article).toHaveTextContent('Agent')
    expect(article?.querySelector('.run-status')).toBeNull()
    expect(article?.querySelector('.run')).toBeNull()
    expect(article?.querySelector('.tool')).toBeNull()
    expect(screen.queryByRole('button', { name: '停止' })).toBeNull()
    expect(article?.querySelector('.msg__content-row')).toHaveTextContent('最终回复')
  })

  it('用户消息行不挂运行状态', () => {
    const view = render(<ChatMessageRow {...rowProps(trigger)} />)
    expect(view.container.querySelector('.run-status')).toBeNull()
    expect(view.container.querySelector('.msg--agent')).toBeNull()
  })
})

describe('AgentRunRow 进行中行', () => {
  it('还没流式输出正文时只显示一行动态状态，不做卡片', () => {
    const group = groupRunsByRoot([
      run({ runId: '9001' }),
      run({
        runId: '9002',
        rootRunId: '9001',
        parentRunId: '9001',
        activity: '正在查找记忆…',
      }),
    ]).get('9001')
    const view = render(<AgentRunRow group={group!} agentName="小助手" onStop={noop} />)
    const status = view.container.querySelector('.run-status')
    expect(status).not.toBeNull()
    expect(status).toHaveTextContent('正在查找记忆…')
    expect(view.container.querySelector('.run')).toBeNull()
    expect(view.container.querySelector('.run__timeline, .tool')).toBeNull()
    expect(view.container.querySelectorAll('.run-status')).toHaveLength(1)
    expect(screen.queryByTestId('markdown')).toBeNull()
  })

  it('默认状态回落到“正在思考…”，停止按钮挂在消息头并回传触发消息', () => {
    const onStop = vi.fn()
    const group = groupRunsByRoot([run({ runId: '9001', activity: null })]).get('9001')
    render(
      <AgentRunRow
        group={group!}
        agentName="小助手"
        trigger={trigger}
        canStop
        onStop={onStop}
      />,
    )
    expect(screen.getByRole('status')).toHaveTextContent('正在思考…')
    const stop = screen.getByRole('button', { name: '停止' })
    expect(stop.closest('.msg__head')).not.toBeNull()
    fireEvent.click(stop)
    expect(onStop).toHaveBeenCalledWith(trigger)
  })

  it('子运行跟着根运行一起叫停，只保留一个停止按钮', () => {
    const group = groupRunsByRoot([
      run({ runId: '9001' }),
      run({ runId: '9002', parentRunId: '9001', agentId: '8' }),
    ]).get('9001')
    render(
      <AgentRunRow group={group!} agentName="小助手" trigger={trigger} canStop onStop={noop} />,
    )
    expect(screen.getAllByRole('button', { name: '停止' })).toHaveLength(1)
  })

  it('没有停止权限时不显示停止按钮', () => {
    const group = groupRunsByRoot([run({ runId: '9001' })]).get('9001')
    render(
      <AgentRunRow
        group={group!}
        agentName="小助手"
        trigger={trigger}
        canStop={false}
        onStop={noop}
      />,
    )
    expect(screen.queryByRole('button', { name: '停止' })).toBeNull()
  })

  it('正在停止时按钮禁用并显示“停止中”，状态行显示停止文案', () => {
    const group = groupRunsByRoot([
      run({ runId: '9001', status: 'CANCELLING', activity: '正在停止…' }),
    ]).get('9001')
    render(
      <AgentRunRow group={group!} agentName="小助手" trigger={trigger} canStop stopping onStop={noop} />,
    )
    expect(screen.getByRole('button', { name: '停止中' })).toBeDisabled()
    expect(screen.getByRole('status')).toHaveTextContent('正在停止…')
  })

  it('开始流式输出正文后状态占位隐去，只留正文，停止按钮仍在', () => {
    const group = groupRunsByRoot([
      run({ runId: '9001', segments: [{ round: 1, text: '流式第一句' }] }),
    ]).get('9001')
    const view = render(
      <AgentRunRow group={group!} agentName="小助手" trigger={trigger} canStop onStop={noop} />,
    )
    expect(screen.getByTestId('markdown')).toHaveTextContent('流式第一句')
    expect(view.container.querySelector('.msg__content-row')).not.toBeNull()
    expect(view.container.querySelector('.run-status')).toBeNull()
    expect(screen.getByRole('button', { name: '停止' })).toBeInTheDocument()
  })

  it('新一轮还没有正文时重新显示状态行，旧轮文字不再出现', () => {
    const group = groupRunsByRoot([
      run({
        runId: '9001',
        round: 2,
        segments: [{ round: 1, text: '上一轮的过渡文字' }],
        activity: DEFAULT_ACTIVITY,
      }),
    ]).get('9001')
    const view = render(<AgentRunRow group={group!} agentName="小助手" onStop={noop} />)
    expect(view.container.querySelector('.run-status')).toHaveTextContent(DEFAULT_ACTIVITY)
    expect(screen.queryByText('上一轮的过渡文字')).toBeNull()
    expect(screen.queryByTestId('markdown')).toBeNull()
  })

  it('失败且没有最终回复时显示精简错误提示', () => {
    const failed = groupRunsByRoot([
      run({ runId: '9001', status: 'FAILED', activity: null, result: '模型超时' }),
    ]).get('9001')
    const view = render(<AgentRunRow group={failed!} agentName="小助手" onStop={noop} />)
    expect(view.container.querySelector('.run-status--fail')).toHaveTextContent('模型超时')
    expect(view.container.querySelector('.run-status')).toHaveTextContent('模型超时')
  })

  it('取消且没有最终回复时显示极轻的“已停止”', () => {
    const cancelled = groupRunsByRoot([
      run({ runId: '9001', status: 'CANCELLED', activity: null }),
    ]).get('9001')
    const view = render(<AgentRunRow group={cancelled!} agentName="小助手" onStop={noop} />)
    expect(view.container.querySelector('.run-status--stopped')).toHaveTextContent('已停止')
  })

  it('进行中行也是标准 Agent 消息行', () => {
    const group = groupRunsByRoot([run({ runId: '9001' })]).get('9001')
    const view = render(
      <AgentRunRow group={group!} agentName="小助手" trigger={trigger} onStop={noop} />,
    )
    const article = view.container.querySelector('.msg--agent')
    expect(article).not.toBeNull()
    expect(article?.querySelector('.avatar--agent')).not.toBeNull()
    expect(article).toHaveTextContent('小助手')
    expect(article).toHaveTextContent('Agent')
    expect(article).toHaveAttribute('aria-label', '小助手正在回复')
  })
})
