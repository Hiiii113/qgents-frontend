import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { AuthContext } from '@/context/AuthContext'
import type { ChatMember } from '@/types/chat'
import { clampContextMenuPosition, type AgentMemberRunState } from './agentRunRows'
import { MembersPanel } from './MembersPanel'

const members: ChatMember[] = [
  {
    id: 'u-1',
    displayName: '产品同学',
    email: 'pm@example.com',
    memberType: 'USER',
  },
  {
    id: 'u-2',
    displayName: '前端同事',
    email: 'fe@example.com',
    memberType: 'USER',
  },
  {
    id: 'a-fe',
    displayName: '前端 Agent',
    memberType: 'AGENT',
    description: '负责登录页与交互联调',
  },
  {
    id: 'a-be',
    displayName: '后端 Agent',
    memberType: 'AGENT',
    description: '负责登录接口与鉴权',
  },
  {
    id: 'a-qa',
    displayName: '测试 Agent',
    memberType: 'AGENT',
    description: '负责回归验收',
  },
]

function renderPanel(options?: {
  agentStates?: Map<string, AgentMemberRunState>
  stoppingAgentId?: string | null
  onStopAgent?: (member: ChatMember) => void
  onOpenAgentPlan?: (member: ChatMember) => void
  onMention?: (member: ChatMember) => void
  onClose?: () => void
}) {
  const onStopAgent = options?.onStopAgent ?? vi.fn()
  const onOpenAgentPlan = options?.onOpenAgentPlan ?? vi.fn()
  const onClose = options?.onClose ?? vi.fn()
  const authValue = {
    user: { id: 'u-2', username: 'fe', displayName: '前端同事', email: 'fe@example.com' },
    token: 'tok',
    loading: false,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    refreshUser: vi.fn(),
  }
  const result = render(
    <AuthContext.Provider value={authValue as never}>
      <MembersPanel
        groupTitle="完成登录功能"
        members={members}
        pending={false}
        error={null}
        onRetry={vi.fn()}
        onClose={onClose}
        onInvite={vi.fn()}
        inviteDisabled={false}
        agentStates={options?.agentStates}
        stoppingAgentId={options?.stoppingAgentId}
        onStopAgent={options && 'onStopAgent' in options ? options.onStopAgent : onStopAgent}
        onOpenAgentPlan={onOpenAgentPlan}
        onMention={options?.onMention}
      />
    </AuthContext.Provider>,
  )
  return { ...result, onStopAgent, onOpenAgentPlan, onClose }
}

describe('MembersPanel', () => {
  it('displays explicit text run status for running, stopping, and idle agents', () => {
    const agentStates = new Map<string, AgentMemberRunState>([
      ['a-fe', { status: 'RUNNING', canStop: true, activity: '正在编写登录表单…' }],
      ['a-be', { status: 'CANCELLING', canStop: true, activity: '正在停止…' }],
    ])

    renderPanel({ agentStates })

    const feRow = document.querySelector('[data-member-id="a-fe"]')!
    const beRow = document.querySelector('[data-member-id="a-be"]')!
    const qaRow = document.querySelector('[data-member-id="a-qa"]')!

    expect(feRow).toHaveAttribute('data-agent-status', 'RUNNING')
    expect(feRow).toHaveTextContent('运行中')
    expect(feRow).toHaveTextContent('正在编写登录表单…')

    expect(beRow).toHaveAttribute('data-agent-status', 'CANCELLING')
    expect(beRow).toHaveTextContent('停止中')
    expect(beRow).toHaveTextContent('正在停止…')

    expect(qaRow).toHaveAttribute('data-agent-status', 'IDLE')
    expect(qaRow).toHaveTextContent('空闲')
    expect(qaRow).toHaveTextContent('负责回归验收')
  })

  it('opens the same menu by tapping the running status without stopping immediately', () => {
    const { onStopAgent } = renderPanel({
      agentStates: new Map([['a-fe', { status: 'RUNNING', canStop: true, activity: '正在思考…' }]]),
    })
    fireEvent.click(screen.getByRole('button', { name: '前端 Agent 运行中' }))
    expect(onStopAgent).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('menuitem', { name: '停止运行' }))
    expect(onStopAgent).toHaveBeenCalledWith(expect.objectContaining({ id: 'a-fe' }))
  })

  it('opens focused context menu on right-click of running agent and stops on click', () => {
    const agentStates = new Map<string, AgentMemberRunState>([
      ['a-fe', { status: 'RUNNING', canStop: true, activity: '正在思考…' }],
    ])
    const { onStopAgent } = renderPanel({ agentStates })

    const avatar = screen.getByRole('button', { name: '成员操作：前端 Agent' })
    fireEvent.contextMenu(avatar, { clientX: 920, clientY: 220 })

    const menu = screen.getByRole('menu', { name: '前端 Agent 操作' })
    const stopItem = screen.getByRole('menuitem', { name: '停止运行' })
    expect(menu).toBeInTheDocument()
    expect(stopItem).toHaveFocus()

    fireEvent.click(stopItem)
    expect(onStopAgent).toHaveBeenCalledTimes(1)
    expect(onStopAgent).toHaveBeenCalledWith(expect.objectContaining({ id: 'a-fe' }))
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('opens member avatar actions and mentions a human member', () => {
    const onMention = vi.fn()
    renderPanel({ onMention, onStopAgent: undefined })

    fireEvent.click(screen.getByRole('button', { name: '成员操作：产品同学' }))

    expect(screen.getByRole('menu', { name: '产品同学 操作' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('menuitem', { name: '提及产品同学' }))
    expect(onMention).toHaveBeenCalledWith(expect.objectContaining({ id: 'u-1' }))
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('opens an agent avatar menu with mention and stop actions', () => {
    renderPanel({
      agentStates: new Map([['a-fe', { status: 'RUNNING', canStop: true, activity: '正在思考…' }]]),
      onMention: vi.fn(),
    })

    fireEvent.click(screen.getByRole('button', { name: '成员操作：前端 Agent' }))

    expect(screen.getByRole('menuitem', { name: '提及前端 Agent' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: '停止运行' })).toBeInTheDocument()
  })

  it('opens the mention menu by right-clicking a member avatar', () => {
    renderPanel({ onMention: vi.fn() })

    fireEvent.contextMenu(screen.getByRole('button', { name: '成员操作：产品同学' }), {
      clientX: 260,
      clientY: 180,
    })

    expect(screen.getByRole('menuitem', { name: '提及产品同学' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: '停止运行' })).not.toBeInTheDocument()
  })

  it('does not offer stop menu for idle or stopping agents or human members', () => {
    const agentStates = new Map<string, AgentMemberRunState>([
      ['a-be', { status: 'CANCELLING', canStop: true, activity: '正在停止…' }],
    ])
    renderPanel({ agentStates })

    fireEvent.contextMenu(screen.getByRole('button', { name: '成员操作：测试 Agent' }))
    fireEvent.contextMenu(screen.getByRole('button', { name: '成员操作：后端 Agent' }))
    fireEvent.contextMenu(screen.getByRole('button', { name: '成员操作：产品同学' }))

    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('closes context menu on Escape before closing panel and on outside click', () => {
    const agentStates = new Map<string, AgentMemberRunState>([
      ['a-fe', { status: 'RUNNING', canStop: true, activity: '正在思考…' }],
    ])
    const { onClose } = renderPanel({ agentStates })
    const avatar = screen.getByRole('button', { name: '成员操作：前端 Agent' })

    fireEvent.contextMenu(avatar, { clientX: 300, clientY: 200 })
    expect(screen.getByRole('menu')).toBeInTheDocument()

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)

    fireEvent.contextMenu(avatar, { clientX: 300, clientY: 200 })
    expect(screen.getByRole('menu')).toBeInTheDocument()
    fireEvent.mouseDown(document.body)
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('clamps context menu inside viewport near right and bottom edges', () => {
    expect(clampContextMenuPosition(1270, 790, 180, 76, 1280, 800)).toEqual({
      left: 1090,
      top: 714,
    })
    expect(clampContextMenuPosition(2, 4, 180, 76, 1280, 800)).toEqual({
      left: 8,
      top: 8,
    })
  })

  it('opens agent plan panel when clicking an idle or running agent entry', () => {
    const { onOpenAgentPlan } = renderPanel({
      agentStates: new Map([['a-fe', { status: 'RUNNING', canStop: true, activity: '正在编写登录表单…' }]]),
    })
    fireEvent.click(screen.getByRole('button', { name: '查看 测试 Agent 的计划' }))
    expect(onOpenAgentPlan).toHaveBeenCalledWith(expect.objectContaining({ id: 'a-qa' }))
    fireEvent.click(screen.getByRole('button', { name: '查看 前端 Agent 的计划' }))
    expect(onOpenAgentPlan).toHaveBeenCalledWith(expect.objectContaining({ id: 'a-fe' }))
  })
})
