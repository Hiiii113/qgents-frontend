import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dispatchRealtimeFrame } from '@/realtime/realtimeClient'
import { fetchAgentPlan, fetchAgentPlans, fetchAgentRunSnapshots } from './agentRunsApi'
import type { AgentPlan, AgentRun } from './types'
import { AGENT_RUN_POLL_INTERVAL_MS, useAgentRuns } from './useAgentRuns'

const realtime = vi.hoisted(() => ({
  status: 'connected' as 'idle' | 'connecting' | 'connected' | 'disconnected',
  reconnectListeners: new Set<() => void>(),
}))

vi.mock('./agentRunsApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./agentRunsApi')>()),
  fetchAgentRunSnapshots: vi.fn(),
  fetchAgentPlans: vi.fn(),
  fetchAgentPlan: vi.fn(),
}))

vi.mock('@/realtime/realtimeClient', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/realtime/realtimeClient')>()
  return {
    ...actual,
    useRealtimeConnectionStatus: () => realtime.status,
    subscribeRealtimeReconnect: (listener: () => void) => {
      realtime.reconnectListeners.add(listener)
      return () => {
        realtime.reconnectListeners.delete(listener)
      }
    },
  }
})

function snapshot(runId: string, extra: Partial<AgentRun> = {}): AgentRun {
  return {
    runId,
    parentRunId: null,
    rootRunId: runId,
    projectId: 'p1',
    topicId: 'g1',
    agentId: '7',
    agentName: '小助手',
    agentAvatarUrl: null,
    triggerMessageId: '8801',
    createdBy: '2',
    canCancel: true,
    status: 'RUNNING',
    failureCode: null,
    round: 1,
    rounds: 0,
    promptTokens: 0,
    cachedTokens: 0,
    cacheHitRate: 0,
    revision: 1,
    activity: '正在工作',
    planAdopted: false,
    currentPlanStep: null,
    planCompletedCount: 0,
    planTotalCount: 0,
    workspace: null,
    steps: [],
    result: null,
    createdAt: '2026-06-20T03:01:02.123Z',
    finishedAt: null,
    ...extra,
  }
}

function plan(agentId: string, extra: Partial<AgentPlan> = {}): AgentPlan {
  return {
    projectId: 'p1',
    topicId: 'g1',
    agentId,
    agentName: agentId === '7' ? '小助手' : '数据助手',
    agentAvatarUrl: null,
    steps: [{ content: '检查需求', status: 'IN_PROGRESS' }],
    completedCount: 0,
    totalCount: 1,
    revision: 1,
    updatedAt: '2026-06-20T03:02:00.000Z',
    ...extra,
  }
}

function pushFrame(
  type: string,
  payload: Record<string, unknown>,
  scope: { projectId?: string; topicId?: string | null } = {},
): void {
  dispatchRealtimeFrame({
    type,
    scope: 'project',
    projectId: scope.projectId ?? 'p1',
    topicId: scope.topicId === undefined ? 'g1' : scope.topicId,
    payload,
  })
}

function renderAgentRuns(props?: { projectId?: string; topicId?: string }) {
  return renderHook((current) => useAgentRuns(current), {
    initialProps: { projectId: 'p1', topicId: 'g1', ...props },
  })
}

beforeEach(() => {
  realtime.status = 'connected'
  realtime.reconnectListeners.clear()
  vi.mocked(fetchAgentRunSnapshots).mockReset().mockResolvedValue([])
  vi.mocked(fetchAgentPlans).mockReset().mockResolvedValue([])
  vi.mocked(fetchAgentPlan).mockReset().mockResolvedValue(plan('7', { steps: [], totalCount: 0, revision: 0 }))
})

afterEach(() => {
  vi.useRealTimers()
})

describe('useAgentRuns 会话运行与计划同步（#61）', () => {
  it('挂载即拉取活跃运行快照与当前会话计划，并接收 WS 增量更新', async () => {
    vi.mocked(fetchAgentRunSnapshots).mockResolvedValue([snapshot('123')])
    vi.mocked(fetchAgentPlans).mockResolvedValue([plan('7')])
    const { result } = renderAgentRuns()

    await waitFor(() => expect(result.current.runs.map((run) => run.runId)).toEqual(['123']))
    expect(result.current.plans['7']?.steps).toEqual([{ content: '检查需求', status: 'IN_PROGRESS' }])
    expect(fetchAgentRunSnapshots).toHaveBeenCalledWith('p1', 'g1', expect.any(AbortSignal))
    expect(fetchAgentPlans).toHaveBeenCalledWith('p1', 'g1', expect.any(AbortSignal))

    // 收到 agent-plan.updated 立即覆盖清单
    act(() =>
      pushFrame('agent-plan.updated', {
        ...plan('7', {
          revision: 2,
          steps: [
            { content: '检查需求', status: 'COMPLETED' },
            { content: '编写代码', status: 'IN_PROGRESS' },
          ],
          completedCount: 1,
          totalCount: 2,
        }),
      }),
    )
    expect(result.current.plans['7']?.steps).toHaveLength(2)
    expect(result.current.plans['7']?.completedCount).toBe(1)

    // 运行结束立即从活跃 runs 移除，但保留该 Agent 当前计划
    act(() =>
      pushFrame('agent-run.updated', {
        ...snapshot('123', {
          revision: 2,
          status: 'SUCCEEDED',
          activity: null,
          workspace: null,
          steps: [],
        }),
      }),
    )
    expect(result.current.runs).toEqual([])
    expect(result.current.plans['7']?.steps).toHaveLength(2)
  })

  it('只接收本会话帧：其他项目/会话的运行和计划更新被忽略；切会话时彻底隔离', async () => {
    vi.mocked(fetchAgentRunSnapshots)
      .mockResolvedValueOnce([snapshot('123')])
      .mockResolvedValueOnce([snapshot('456', { topicId: 'g2' })])
    vi.mocked(fetchAgentPlans)
      .mockResolvedValueOnce([plan('7', { topicId: 'g1' })])
      .mockResolvedValueOnce([plan('7', { topicId: 'g2', steps: [{ content: '另一个会话的计划', status: 'PENDING' }] })])

    const { result, rerender } = renderAgentRuns()
    await waitFor(() => expect(result.current.runs.map((r) => r.runId)).toEqual(['123']))

    act(() =>
      pushFrame('agent-run.updated', { ...snapshot('900', { projectId: 'p2' }) }, { projectId: 'p2' }),
    )
    act(() =>
      pushFrame('agent-plan.updated', { ...plan('7', { topicId: 'g2', revision: 9 }) }, { topicId: 'g2' }),
    )
    expect(result.current.runs.map((r) => r.runId)).toEqual(['123'])
    expect(result.current.plans['7']?.steps[0]?.content).toBe('检查需求')

    rerender({ projectId: 'p1', topicId: 'g2' })
    await waitFor(() => expect(result.current.runs.map((r) => r.runId)).toEqual(['456']))
    expect(result.current.plans['7']?.steps[0]?.content).toBe('另一个会话的计划')
  })

  it('refreshAgentPlan 拉取单个 Agent 计划并更新空态', async () => {
    vi.mocked(fetchAgentPlans).mockResolvedValue([plan('7', { revision: 1 })])
    const { result } = renderAgentRuns()
    await waitFor(() => expect(result.current.plans['7']?.steps).toHaveLength(1))

    vi.mocked(fetchAgentPlan).mockResolvedValueOnce(
      plan('7', { revision: 2, steps: [], completedCount: 0, totalCount: 0 }),
    )
    await act(async () => {
      await result.current.refreshAgentPlan('7')
    })

    expect(fetchAgentPlan).toHaveBeenCalledWith('p1', 'g1', '7', expect.any(AbortSignal))
    expect(result.current.plans['7']?.steps).toEqual([])
  })

  it('WS 重连时补拉活跃运行与计划，离线期间结束的运行不再残留', async () => {
    vi.mocked(fetchAgentRunSnapshots)
      .mockResolvedValueOnce([snapshot('123')])
      .mockResolvedValueOnce([])
    const { result } = renderAgentRuns()
    await waitFor(() => expect(result.current.runs.map((r) => r.runId)).toEqual(['123']))

    await act(async () => {
      for (const listener of realtime.reconnectListeners) listener()
    })
    await waitFor(() => expect(result.current.runs).toEqual([]))
    expect(fetchAgentRunSnapshots).toHaveBeenCalledTimes(2)
    expect(fetchAgentPlans).toHaveBeenCalledTimes(2)
  })

  it('计划拉取失败时仍显示运行并提示重试', async () => {
    vi.mocked(fetchAgentRunSnapshots).mockResolvedValue([snapshot('123')])
    vi.mocked(fetchAgentPlans).mockRejectedValueOnce(new Error('network'))
    const { result } = renderAgentRuns()
    await waitFor(() => expect(result.current.runs.map((run) => run.runId)).toEqual(['123']))
    expect(result.current.error).toContain('计划')
    act(() => result.current.retry())
    await waitFor(() => expect(result.current.error).toBeNull())
  })
  it('快照失败展示可见错误，重试后恢复；WS 断开期间按 1s 轮询兜底', async () => {
    vi.mocked(fetchAgentRunSnapshots).mockRejectedValueOnce(new Error('network'))
    const { result, rerender } = renderAgentRuns()
    await waitFor(() => expect(result.current.error).toContain('获取 Agent 运行状态失败'))

    vi.mocked(fetchAgentRunSnapshots).mockResolvedValue([snapshot('123')])
    act(() => result.current.retry())
    await waitFor(() => expect(result.current.error).toBeNull())
    await waitFor(() => expect(result.current.runs.map((r) => r.runId)).toEqual(['123']))

    vi.useFakeTimers()
    realtime.status = 'disconnected'
    rerender({ projectId: 'p1', topicId: 'g1' })
    const beforePoll = vi.mocked(fetchAgentRunSnapshots).mock.calls.length

    await act(async () => {
      await vi.advanceTimersByTimeAsync(AGENT_RUN_POLL_INTERVAL_MS)
    })
    expect(fetchAgentRunSnapshots).toHaveBeenCalledTimes(beforePoll + 1)

    realtime.status = 'connected'
    rerender({ projectId: 'p1', topicId: 'g1' })
    const afterReconnect = vi.mocked(fetchAgentRunSnapshots).mock.calls.length
    await act(async () => {
      await vi.advanceTimersByTimeAsync(AGENT_RUN_POLL_INTERVAL_MS * 3)
    })
    expect(fetchAgentRunSnapshots).toHaveBeenCalledTimes(afterReconnect)
  })
})
