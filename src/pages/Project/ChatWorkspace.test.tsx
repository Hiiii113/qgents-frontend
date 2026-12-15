import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/context/AuthContext'
import { AuthProvider } from '@/context/AuthProvider'
import {
  cancelAgentRun,
  fetchAgentPlan,
  fetchAgentPlans,
  fetchAgentRunSnapshots,
  type AgentPlan,
  type AgentRun,
} from '@/features/agent-runs'
import { chatKeys } from '@/query/chatKeys'
import { dispatchRealtimeFrame } from '@/realtime/realtimeClient'
import { useAppUiStore } from '@/store/appUiStore'
import { renderWorkspace } from '@/test/renderWorkspace'
import ChatWorkspace from './ChatWorkspace'

vi.mock('@/features/agent-runs/agentRunsApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/agent-runs/agentRunsApi')>()),
  fetchAgentRunSnapshots: vi.fn(),
  fetchAgentPlans: vi.fn(),
  fetchAgentPlan: vi.fn(),
  cancelAgentRun: vi.fn(),
}))

vi.mock('@/components/chat/LazyChatMarkdown', () => ({
  LazyChatMarkdown: ({ text }: { text: string }) => <div data-testid="markdown">{text}</div>,
}))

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

const realtime = vi.hoisted(() => ({
  status: 'connected' as const,
}))

vi.mock('@/realtime/realtimeClient', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/realtime/realtimeClient')>()
  return {
    ...actual,
    useRealtimeConnectionStatus: () => realtime.status,
    subscribeRealtimeReconnect: () => () => undefined,
  }
})

function makeRun(runId: string, extra: Partial<AgentRun> = {}): AgentRun {
  return {
    runId,
    parentRunId: null,
    rootRunId: runId,
    projectId: 'p1',
    topicId: 'g1',
    agentId: 'a1',
    agentName: '前端助手',
    agentAvatarUrl: null,
    triggerMessageId: 'm1',
    createdBy: 'u2',
    canCancel: false,
    status: 'RUNNING',
    failureCode: null,
    round: 1,
    rounds: 0,
    promptTokens: 0,
    cachedTokens: 0,
    cacheHitRate: 0,
    revision: 1,
    activity: '读取代码',
    planAdopted: true,
    currentPlanStep: '重构状态栏',
    planCompletedCount: 1,
    planTotalCount: 2,
    workspace: { workspaceId: 'w1', name: '默认工作区', isDefault: true },
    steps: [
      {
        stepId: `${runId}:c1`,
        sequence: 1,
        summary: '读取 ChatPanel.tsx',
        status: 'SUCCEEDED',
        fromSubagent: false,
        startedAt: '2026-10-01T00:00:01Z',
        finishedAt: '2026-10-01T00:00:02Z',
      },
    ],
    result: null,
    createdAt: '2026-10-01T00:00:00Z',
    finishedAt: null,
    ...extra,
  }
}

function makePlan(agentId: string, extra: Partial<AgentPlan> = {}): AgentPlan {
  return {
    projectId: 'p1',
    topicId: 'g1',
    agentId,
    agentName: agentId === 'a1' ? '前端助手' : '后端助手',
    agentAvatarUrl: null,
    steps: [
      { content: '梳理需求', status: 'COMPLETED' },
      { content: '重构状态栏', status: 'IN_PROGRESS' },
    ],
    completedCount: 1,
    totalCount: 2,
    revision: 1,
    updatedAt: '2026-10-01T00:00:05Z',
    ...extra,
  }
}

const authed = {
  user: { id: 'u1', username: 'member', displayName: '普通成员', email: 'm@example.com' },
  token: 'tok',
  loading: false,
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
  refreshUser: vi.fn(),
}

beforeEach(() => {
  vi.mocked(fetchAgentRunSnapshots).mockReset().mockResolvedValue([])
  vi.mocked(fetchAgentPlans).mockReset().mockResolvedValue([])
  vi.mocked(fetchAgentPlan)
    .mockReset()
    .mockImplementation(async (_projectId, topicId, agentId) =>
      makePlan(agentId, { topicId, steps: [], completedCount: 0, totalCount: 0, revision: 0 }),
    )
  vi.mocked(cancelAgentRun).mockReset().mockResolvedValue({ cancelledRuns: 1 })
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

it('keeps the conversation drawer open while browsing tabs and leaves the current view on dismissal', () => {
  renderWorkspace(
    <AuthProvider><ChatWorkspace /></AuthProvider>,
    '/app/projects/p1/chat?view=direct',
    '/app/projects/:projectId/chat',
    (client) => {
      client.setQueryData(['projects', 'p1'], { id: 'p1', teamId: 't1' })
      client.setQueryData(chatKeys.topics('p1'), [{ id: 'g1', title: '设计评审' }])
      client.setQueryData(chatKeys.conversations('p1'), [])
      useAppUiStore.getState().setChatContextOpen(true)
    },
  )

  fireEvent.click(screen.getByRole('tab', { name: '话题' }))
  const drawer = screen.getByRole('dialog', { name: '会话列表' })
  expect(within(drawer).getByText('设计评审')).toBeInTheDocument()
  fireEvent.click(within(drawer).getByRole('button', { name: '关闭会话列表' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(screen.getByText('选择一条私聊')).toBeInTheDocument()
})

describe('ChatWorkspace Topic 与私聊运行可视化与计划面板（#61）', () => {
  it('Topic 多条运行默认折叠，成员可见性与停止权限分离；展开切换详情，运行结束后切回仅计划视图', async () => {
    const run1 = makeRun('9001', {
      agentId: 'a1',
      agentName: '前端助手',
      createdBy: 'u2',
      canCancel: false,
    })
    const run2 = makeRun('9002', {
      agentId: 'a2',
      agentName: '后端助手',
      createdBy: 'u1',
      canCancel: true,
      planAdopted: false,
      currentPlanStep: null,
      planCompletedCount: 0,
      planTotalCount: 0,
      workspace: null,
      activity: '排查接口',
      steps: [
        {
          stepId: '9002:c1',
          sequence: 1,
          summary: '查询日志',
          status: 'RUNNING',
          fromSubagent: false,
          startedAt: '2026-10-01T00:00:03Z',
          finishedAt: null,
        },
      ],
    })
    const plan1 = makePlan('a1')
    vi.mocked(fetchAgentRunSnapshots).mockResolvedValue([run1, run2])
    vi.mocked(fetchAgentPlans).mockResolvedValue([plan1])
    vi.mocked(fetchAgentPlan).mockImplementation(async (_p, _t, agentId) =>
      agentId === 'a1'
        ? plan1
        : makePlan(agentId, { steps: [], completedCount: 0, totalCount: 0, revision: 0 }),
    )

    renderWorkspace(
      <AuthContext.Provider value={authed as never}>
        <ChatWorkspace />
      </AuthContext.Provider>,
      '/app/projects/p1/chat?topicId=g1',
      '/app/projects/:projectId/chat',
      (client) => {
        client.setQueryData(['projects', 'p1'], {
          id: 'p1',
          teamId: 't1',
          name: '项目一',
          role: 'PROJECT_MEMBER',
          status: 'ACTIVE',
        })
        client.setQueryData(chatKeys.topics('p1'), [
          { id: 'g1', projectId: 'p1', title: '研发讨论', defaultTopic: true },
        ])
        client.setQueryData(chatKeys.conversations('p1'), [])
        client.setQueryData(chatKeys.members('p1', 'g1'), [
          { id: 'u1', displayName: '普通成员', memberType: 'USER' },
          { id: 'a1', displayName: '前端助手', memberType: 'AGENT' },
          { id: 'a2', displayName: '后端助手', memberType: 'AGENT' },
        ])
        client.setQueryData(chatKeys.messages('p1', 'g1'), {
          pageParams: [undefined],
          pages: [
            {
              data: [
                {
                  id: 'm1',
                  topicId: 'g1',
                  sequence: 1,
                  type: 'TEXT',
                  content: { text: '@前端助手 @后端助手 一起排查' },
                  senderId: 'u2',
                  senderType: 'USER',
                  senderName: '同事',
                  createdAt: '2026-10-01T00:00:00Z',
                },
              ],
              page: { hasMore: false, nextCursor: null },
            },
          ],
        })
      },
    )

    // 多条默认折叠
    const toggle = await screen.findByRole('button', { name: /2 个 Agent 正在工作/ })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(toggle)

    // 只有自己发起的 9002 有停止按钮，他人触发的 9001 可见但无停止按钮
    expect(screen.queryByRole('button', { name: '停止 前端助手 的运行' })).toBeNull()
    const stopA2 = screen.getByRole('button', { name: '停止 后端助手 的运行' })
    fireEvent.click(stopA2)
    await waitFor(() => expect(cancelAgentRun).toHaveBeenCalledWith('p1', '9002'))

    // 成员侧栏也必须按每条运行的停止权限显示入口。
    fireEvent.click(screen.getByRole('button', { name: '成员' }));
    const membersPanel = screen.getByRole('complementary', { name: '话题成员' });
    expect(within(membersPanel).queryByRole('button', { name: '前端助手 运行中' })).toBeNull();
    fireEvent.click(within(membersPanel).getByRole('button', { name: '后端助手 运行中' }));
    fireEvent.click(screen.getByRole('menuitem', { name: '停止运行' }));
    await waitFor(() => expect(cancelAgentRun).toHaveBeenCalledWith('p1', '9002'));
    fireEvent.click(within(membersPanel).getByRole('button', { name: '收起成员列表' }));

    // 点击 9001 打开右侧面板（含工作区、计划、执行步骤）
    fireEvent.click(screen.getByRole('button', { name: /查看 前端助手 运行详情/ }))
    const panel = await screen.findByRole('complementary', { name: '前端助手 运行详情' })
    expect(within(panel).getByText('默认工作区')).toBeInTheDocument()
    expect(within(panel).getByText('读取 ChatPanel.tsx')).toBeInTheDocument()
    expect(within(panel).getByText('梳理需求')).toBeInTheDocument()

    // 切换到 9002：无工作区、无计划时不虚构
    fireEvent.click(screen.getByRole('button', { name: /查看 后端助手 运行详情/ }))
    const panel2 = await screen.findByRole('complementary', { name: '后端助手 运行详情' })
    expect(within(panel2).queryByText('工作区')).toBeNull()
    expect(within(panel2).queryByText('计划')).toBeNull()
    expect(within(panel2).getByText('查询日志')).toBeInTheDocument()

    // 切回 9001 并结束运行 -> 面板切换为仅显示计划（无工作区、无执行步骤）
    fireEvent.click(screen.getByRole('button', { name: /查看 前端助手 运行详情/ }))
    await screen.findByRole('complementary', { name: '前端助手 运行详情' })

    act(() => {
      dispatchRealtimeFrame({
        type: 'agent-run.updated',
        scope: 'project',
        projectId: 'p1',
        topicId: 'g1',
        resourceId: '9001',
        payload: {
          ...run1,
          revision: 2,
          status: 'SUCCEEDED',
          activity: null,
          workspace: null,
          steps: [],
          planAdopted: false,
          currentPlanStep: null,
          planCompletedCount: 0,
          planTotalCount: 0,
          finishedAt: '2026-10-01T00:01:00Z',
        },
      })
    })

    const endedPanel = await screen.findByRole('complementary', { name: '前端助手 的计划' })
    expect(within(endedPanel).queryByText('默认工作区')).toBeNull()
    expect(within(endedPanel).queryByText('执行步骤')).toBeNull()
    expect(within(endedPanel).getByText('梳理需求')).toBeInTheDocument()
    expect(within(endedPanel).getByText('重构状态栏')).toBeInTheDocument()
  })

  it('私聊同一 Agent 的并发根运行可分别打开，选中运行结束后保留计划视图', async () => {
    const runs = [
      makeRun('9101', { topicId: 'dm1', workspace: { workspaceId: 'w1', name: '工作区一', isDefault: true } }),
      makeRun('9102', { topicId: 'dm1', workspace: { workspaceId: 'w2', name: '工作区二', isDefault: false } }),
    ]
    vi.mocked(fetchAgentRunSnapshots).mockResolvedValue(runs)
    renderWorkspace(
      <AuthContext.Provider value={authed as never}><ChatWorkspace /></AuthContext.Provider>,
      '/app/projects/p1/chat?dm=dm1',
      '/app/projects/:projectId/chat',
      (client) => {
        client.setQueryData(['projects', 'p1'], { id: 'p1', teamId: 't1', role: 'PROJECT_MEMBER', status: 'ACTIVE' })
        client.setQueryData(chatKeys.topics('p1'), [])
        client.setQueryData(chatKeys.conversations('p1'), [{
          id: 'dm1', projectId: 'p1',
          peer: { id: 'a1', type: 'AGENT', displayName: '前端助手' },
        }])
        client.setQueryData(chatKeys.conversationMessages('p1', 'dm1'), {
          pageParams: [undefined], pages: [{ data: [], page: { hasMore: false, nextCursor: null } }],
        })
      },
    )
    fireEvent.click(await screen.findByRole('button', { name: /2 个 Agent 正在工作/ }))
    const rows = screen.getAllByRole('button', { name: '查看 前端助手 运行详情' })
    fireEvent.click(rows[1])
    let panel = await screen.findByRole('complementary', { name: '前端助手 运行详情' })
    expect(within(panel).getByText('工作区二')).toBeInTheDocument()
    expect(rows[1]).toHaveAttribute('aria-current', 'true')
    fireEvent.click(rows[0])
    panel = screen.getByRole('complementary', { name: '前端助手 运行详情' })
    expect(within(panel).getByText('工作区一')).toBeInTheDocument()
    fireEvent.click(rows[1])
    act(() => dispatchRealtimeFrame({
      type: 'agent-run.updated', scope: 'project', projectId: 'p1', topicId: 'dm1',
      payload: { ...runs[1], status: 'SUCCEEDED', revision: 2, workspace: null, steps: [] },
    }))
    panel = await screen.findByRole('complementary', { name: '前端助手 的计划' })
    expect(within(panel).queryByText('工作区一')).toBeNull()
    expect(within(panel).queryByText('执行步骤')).toBeNull()
  })

  it('私聊运行结束后可从头部入口重新打开 Agent 计划面板，空计划展示空态并在覆盖后展示新清单', async () => {
    vi.mocked(fetchAgentRunSnapshots).mockResolvedValue([])
    vi.mocked(fetchAgentPlans).mockResolvedValue([])
    vi.mocked(fetchAgentPlan).mockResolvedValue(
      makePlan('a1', {
        topicId: 'dm1',
        agentName: '私聊助手',
        steps: [],
        completedCount: 0,
        totalCount: 0,
        revision: 0,
      }),
    )

    renderWorkspace(
      <AuthContext.Provider value={authed as never}>
        <ChatWorkspace />
      </AuthContext.Provider>,
      '/app/projects/p1/chat?dm=dm1',
      '/app/projects/:projectId/chat',
      (client) => {
        client.setQueryData(['projects', 'p1'], {
          id: 'p1',
          teamId: 't1',
          name: '项目一',
          role: 'PROJECT_MEMBER',
          status: 'ACTIVE',
        })
        client.setQueryData(chatKeys.topics('p1'), [])
        client.setQueryData(chatKeys.conversations('p1'), [
          {
            id: 'dm1',
            projectId: 'p1',
            peer: { id: 'a1', type: 'AGENT', displayName: '私聊助手', avatarUrl: null },
            lastMessage: null,
            latestActivityAt: '2026-10-01T00:00:00Z',
            createdAt: '2026-10-01T00:00:00Z',
            unreadCount: 0,
          },
        ])
        client.setQueryData(chatKeys.conversationMessages('p1', 'dm1'), {
          pageParams: [undefined],
          pages: [
            {
              data: [
                {
                  id: 'dm-m1',
                  topicId: 'dm1',
                  sequence: 1,
                  type: 'TEXT',
                  content: { text: '帮我准备发布清单' },
                  senderId: 'u1',
                  senderType: 'USER',
                  senderName: '普通成员',
                  createdAt: '2026-10-01T00:00:00Z',
                },
                {
                  id: 'dm-m2',
                  topicId: 'dm1',
                  sequence: 2,
                  type: 'TEXT',
                  content: { text: '好的，我先梳理改动范围，随后同步结果。' },
                  senderId: 'a1',
                  senderType: 'AGENT',
                  senderName: '私聊助手',
                  createdAt: '2026-10-01T00:00:05Z',
                },
              ],
              page: { hasMore: false, nextCursor: null },
            },
          ],
        })
      },
    )

    fireEvent.click(await screen.findByRole('button', { name: '计划' }))
    const panel = await screen.findByRole('complementary', { name: '私聊助手 的计划' })
    expect(within(panel).getByText('暂无计划')).toBeInTheDocument()
    expect(within(panel).queryByText('执行步骤')).toBeNull()

    // 收到计划更新帧后立即展示新清单
    act(() => {
      dispatchRealtimeFrame({
        type: 'agent-plan.updated',
        scope: 'project',
        projectId: 'p1',
        topicId: 'dm1',
        resourceId: 'a1',
        payload: {
          ...makePlan('a1', {
            topicId: 'dm1',
            agentName: '私聊助手',
            revision: 1,
            steps: [{ content: '核对发布版本号', status: 'IN_PROGRESS' }],
            completedCount: 0,
            totalCount: 1,
          }),
        },
      })
    })
    expect(within(panel).getByText('核对发布版本号')).toBeInTheDocument()
    expect(within(panel).queryByText('暂无计划')).toBeNull()
  })
})

it('constrains only the shared topic conversation column', async () => {
  renderWorkspace(
    <AuthProvider><ChatWorkspace /></AuthProvider>,
    '/app/projects/p1/chat?topicId=g1',
    '/app/projects/:projectId/chat',
    (client) => {
      client.setQueryData(['projects', 'p1'], { id: 'p1', teamId: 't1' })
      client.setQueryData(chatKeys.topics('p1'), [{ id: 'g1', title: '设计评审' }])
      client.setQueryData(chatKeys.conversations('p1'), [])
      client.setQueryData(chatKeys.members('p1', 'g1'), [])
      useAppUiStore.getState().setChatContextOpen(true)
      client.setQueryData(chatKeys.messages('p1', 'g1'), {
        pages: [{ data: [{ id: 'm1', topicId: 'g1', type: 'TEXT', content: { text: '你好' }, senderType: 'USER', createdAt: '2026-12-13T00:00:00Z' }], page: { hasMore: false, nextCursor: null } }],
        pageParams: [undefined],
      })
    },
  )

  expect(screen.getByTestId('topic-chat-view')).toBeInTheDocument()
  expect(screen.getByTestId('topic-chat-view')).toHaveClass('view--topic-chat')
  expect(screen.getByTestId('topic-chat-view').querySelector('.chatlog')).toBeInTheDocument()
})
