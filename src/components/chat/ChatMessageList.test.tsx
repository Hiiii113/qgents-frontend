import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ChatMember, ChatMessage } from '@/types/chat'
import { ChatMessageList } from './ChatMessageList'

vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: ({ count }: { count: number }) => ({
    getVirtualItems: () =>
      Array.from({ length: count }, (_, index) => ({
        index,
        key: index,
        start: index * 120,
        end: (index + 1) * 120,
        size: 120,
      })),
    getTotalSize: () => count * 120,
    measureElement: () => undefined,
    scrollToIndex: () => undefined,
  }),
}))

vi.mock('./LazyChatMarkdown', () => ({
  LazyChatMarkdown: ({ text }: { text: string }) => <div data-testid="markdown">{text}</div>,
}))

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const participants: ChatMember[] = [
  { id: '7', displayName: '小助手', memberType: 'AGENT' },
  { id: '8', displayName: '数据助手', memberType: 'AGENT' },
  { id: '2', displayName: '陈同学', memberType: 'USER' },
]

function message(id: string, extra: Partial<ChatMessage> = {}): ChatMessage {
  return {
    id,
    topicId: 'g1',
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

const noop = () => undefined

type ListProps = Parameters<typeof ChatMessageList>[0]

const baseProps: ListProps = {
  messages: [],
  participants,
  loading: false,
  hasMore: false,
  loadingOlder: false,
  targetId: null,
  onLoadOlder: async () => undefined,
  onReply: noop,
  onPreview: noop,
  onLocate: noop,
}

function renderList(initial: Partial<ListProps> = {}) {
  const view = render(<ChatMessageList {...baseProps} {...initial} />)
  return {
    ...view,
    update: (next: Partial<ListProps>) =>
      view.rerender(<ChatMessageList {...baseProps} {...initial} {...next} />),
  }
}

function rowsOf(container: HTMLElement): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>('.chatlog__row')]
}

const trigger = message('m1', { content: { text: '帮我看看这个接口' } })

it('只有系统消息时保留原文并提供提及入口，第一条讨论出现后收起入口', () => {
  const welcome = message('welcome', { senderType: 'SYSTEM', type: 'SYSTEM' })
  const onMention = vi.fn()
  const { update } = renderList({ messages: [welcome], onMention })
  expect(screen.getByText('welcome 的正文')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: '@ 小助手' }))
  expect(onMention).toHaveBeenCalledWith(participants[0])

  update({ messages: [welcome, trigger] })
  expect(screen.queryByRole('button', { name: '@ 小助手' })).not.toBeInTheDocument()
  expect(screen.getByText('welcome 的正文')).toBeInTheDocument()
})

it('group message avatars open member actions and send an @ mention to the composer', () => {
  const onMention = vi.fn()
  renderList({ messages: [trigger], onMention })

  fireEvent.click(screen.getByRole('button', { name: '成员操作：陈同学' }))
  fireEvent.click(screen.getByRole('menuitem', { name: '提及陈同学' }))

  expect(onMention).toHaveBeenCalledWith(participants.find((member) => member.id === '2'))
})

describe('完整消息整条交付（#61）', () => {
  it('开始概述与最终回复各自独立渲染，消息流不插入临时过渡气泡或运行状态行', () => {
    const overview = message('m2', {
      sequence: 2,
      senderType: 'AGENT',
      senderId: '7',
      senderName: '小助手',
      content: { text: '我先排查接口与计划，完成后再汇报。' },
    })
    const finalReply = message('m3', {
      sequence: 3,
      senderType: 'AGENT',
      senderId: '7',
      senderName: '小助手',
      content: { text: '已修复接口并通过测试。' },
      clientMessageId: 'qgent-reply:9001',
    })

    const { container, update } = renderList({ messages: [trigger, overview] })
    expect(rowsOf(container)).toHaveLength(2)
    expect(container.querySelector('.run-status')).toBeNull()
    expect(screen.getByText('我先排查接口与计划，完成后再汇报。')).toBeInTheDocument()

    update({ messages: [trigger, overview, finalReply] })
    expect(rowsOf(container)).toHaveLength(3)
    expect(screen.getByText('我先排查接口与计划，完成后再汇报。')).toBeInTheDocument()
    expect(screen.getByText('已修复接口并通过测试。')).toBeInTheDocument()
    expect(container.querySelector('.run-status')).toBeNull()
  })

  it('点击消息中的 Agent 入口可打开该 Agent 的计划面板', () => {
    const onOpenAgentPlan = vi.fn()
    const reply = message('m2', {
      sequence: 2,
      senderType: 'AGENT',
      senderId: '7',
      senderName: '小助手',
      content: { text: '已完成梳理。' },
    })
    renderList({ messages: [trigger, reply], onOpenAgentPlan })
    fireEvent.click(screen.getByRole('button', { name: '查看 小助手 的计划' }))
    expect(onOpenAgentPlan).toHaveBeenCalledWith({
      agentId: '7',
      agentName: '小助手',
      agentAvatarUrl: null,
    })
  })
})
