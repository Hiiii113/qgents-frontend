import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ChatMessage } from '@/types/chat'
import { ChatMessageRow } from './ChatMessageRow'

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
    topicId: 'g1',
    sequence: 1,
    type: 'TEXT',
    content: { text: `${id} 的正文` },
    senderType: 'USER',
    senderName: '陈同学',
    createdAt: '2026-10-01T00:00:00Z',
    ...extra,
  }
}

function agentMessage(id: string, text = '最终回复', extra: Partial<ChatMessage> = {}): ChatMessage {
  return message(id, {
    senderType: 'AGENT',
    senderId: '7',
    senderName: '小助手',
    content: { text },
    ...extra,
  })
}

const noop = () => undefined

function rowProps(item: ChatMessage, extra: Partial<Parameters<typeof ChatMessageRow>[0]> = {}) {
  return {
    item,
    onReply: noop,
    onPreview: noop,
    onLocate: noop,
    ...extra,
  }
}

describe('ChatMessageRow 整条交付消息（#61）', () => {
  it('Agent 正式消息只渲染完整正文，不带运行卡片、状态行或停止按钮', () => {
    const view = render(
      <ChatMessageRow {...rowProps(agentMessage('r1', '最终回复', { clientMessageId: 'qgent-reply:9001' }))} />,
    )
    const article = view.container.querySelector('.msg--agent')
    expect(article).not.toBeNull()
    expect(article).toHaveAttribute('aria-label', '小助手的消息')
    expect(article?.querySelector('.avatar--agent')).not.toBeNull()
    expect(article).toHaveTextContent('Agent')
    expect(article?.querySelector('.run-status')).toBeNull()
    expect(article?.querySelector('.run')).toBeNull()
    expect(screen.queryByRole('button', { name: '停止' })).toBeNull()
    expect(article?.querySelector('.msg__content-row')).toHaveTextContent('最终回复')
  })

  it('提供 onOpenAgentPlan 时，可通过消息中的 Agent 入口打开计划面板', () => {
    const onOpenAgentPlan = vi.fn()
    render(<ChatMessageRow {...rowProps(agentMessage('r1', '开始概述'), { onOpenAgentPlan })} />)
    fireEvent.click(screen.getByRole('button', { name: '查看 小助手 的计划' }))
    expect(onOpenAgentPlan).toHaveBeenCalledWith({
      agentId: '7',
      agentName: '小助手',
      agentAvatarUrl: null,
    })
  })

  it('用户消息行不挂运行状态也不显示计划入口', () => {
    const onOpenAgentPlan = vi.fn()
    const view = render(<ChatMessageRow {...rowProps(message('m1'), { onOpenAgentPlan })} />)
    expect(view.container.querySelector('.run-status')).toBeNull()
    expect(view.container.querySelector('.msg--agent')).toBeNull()
    expect(screen.queryByRole('button', { name: /计划/ })).toBeNull()
  })

  it('opens an accessible member action menu from the message avatar and mentions them', () => {
    const onMention = vi.fn()
    const member = { id: 'u-2', displayName: '陈同学', memberType: 'USER' as const }
    render(
      <ChatMessageRow
        {...rowProps(message('m1'), { sender: member, onMention })}
      />,
    )

    fireEvent.contextMenu(screen.getByRole('button', { name: '成员操作：陈同学' }), {
      clientX: 200,
      clientY: 180,
    })

    const mention = screen.getByRole('menuitem', { name: '提及陈同学' })
    expect(mention).toHaveFocus()
    fireEvent.click(mention)
    expect(onMention).toHaveBeenCalledWith(member)
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })
})
