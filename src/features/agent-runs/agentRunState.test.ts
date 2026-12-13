import { describe, expect, it } from 'vitest'
import {
  agentRunsReducer,
  initialAgentRunsState,
  listActiveRuns,
  listAgentRuns,
  parseAgentPlan,
  parseAgentPlans,
  parseAgentRunFrame,
  parseAgentRunSnapshots,
  type AgentRunsState,
} from './agentRunState'

const identity = {
  projectId: 'p1',
  topicId: 'g1',
  agentId: '7',
  agentName: '小助手',
  agentAvatarUrl: null,
  triggerMessageId: '8801',
  createdBy: '2',
}

type Extra = Record<string, unknown>

function runPayload(runId: string, extra: Extra = {}) {
  return {
    runId,
    parentRunId: null,
    rootRunId: runId,
    ...identity,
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

function snapshot(runId: string, extra: Extra = {}) {
  return {
    ...runPayload(runId),
    canCancel: true,
    ...extra,
  }
}

function planPayload(agentId: string, extra: Extra = {}) {
  return {
    projectId: 'p1',
    topicId: 'g1',
    agentId,
    agentName: agentId === '7' ? '小助手' : '数据助手',
    agentAvatarUrl: null,
    steps: [],
    completedCount: 0,
    totalCount: 0,
    revision: 1,
    updatedAt: '2026-06-20T03:02:00.000Z',
    ...extra,
  }
}

function stream(state: AgentRunsState, frameType: string, payload: unknown): AgentRunsState {
  const event = parseAgentRunFrame(frameType, payload)
  if (!event) throw new Error(`frame did not parse: ${frameType}`)
  return agentRunsReducer(state, { type: 'stream', event })
}

function applySnapshots(
  state: AgentRunsState,
  list: unknown[],
  options: { activeOnly?: boolean; knownRunIds?: string[] } = {},
): AgentRunsState {
  return agentRunsReducer(state, {
    type: 'snapshots',
    snapshots: parseAgentRunSnapshots(list),
    activeOnly: options.activeOnly,
    knownRunIds: options.knownRunIds,
  })
}

describe('agent-run 快照与实时事件合并（#61）', () => {
  it('解析工作区、计划采用状态、进度与执行步骤；未使用工作区时不虚构', () => {
    const parsed = parseAgentRunSnapshots([
      snapshot('101', {
        workspace: { workspaceId: 'w1', name: '默认工作区', isDefault: true },
        planAdopted: true,
        currentPlanStep: '编写接口',
        planCompletedCount: 1,
        planTotalCount: 3,
        steps: [
          {
            stepId: '101:c1',
            sequence: 1,
            summary: '读取配置文件',
            status: 'SUCCEEDED',
            fromSubagent: false,
            startedAt: '2026-06-20T03:01:03Z',
            finishedAt: '2026-06-20T03:01:04Z',
          },
          {
            stepId: '102:c2',
            sequence: 2,
            summary: '运行单元测试',
            status: 'RUNNING',
            fromSubagent: true,
            startedAt: '2026-06-20T03:01:05Z',
            finishedAt: null,
          },
        ],
      }),
      snapshot('102', { workspace: null, planAdopted: false }),
    ])

    expect(parsed[0].workspace).toEqual({
      workspaceId: 'w1',
      name: '默认工作区',
      isDefault: true,
    })
    expect(parsed[0].planAdopted).toBe(true)
    expect(parsed[0].currentPlanStep).toBe('编写接口')
    expect(parsed[0].planCompletedCount).toBe(1)
    expect(parsed[0].planTotalCount).toBe(3)
    expect(parsed[0].steps).toEqual([
      {
        stepId: '101:c1',
        sequence: 1,
        summary: '读取配置文件',
        status: 'SUCCEEDED',
        fromSubagent: false,
        startedAt: '2026-06-20T03:01:03Z',
        finishedAt: '2026-06-20T03:01:04Z',
      },
      {
        stepId: '102:c2',
        sequence: 2,
        summary: '运行单元测试',
        status: 'RUNNING',
        fromSubagent: true,
        startedAt: '2026-06-20T03:01:05Z',
        finishedAt: null,
      },
    ])
    expect(parsed[1].workspace).toBeNull()
    expect(parsed[1].planAdopted).toBe(false)
    expect(parsed[1].steps).toEqual([])
  })

  it('忽略已移除的 agent-run.delta 帧以及缺少必要字段的非法帧', () => {
    expect(
      parseAgentRunFrame('agent-run.delta', { ...runPayload('101'), seq: 1, text: '过渡正文' }),
    ).toBeNull()
    expect(parseAgentRunFrame('agent-run.updated', null)).toBeNull()
    expect(parseAgentRunFrame('agent-run.updated', { runId: '101' })).toBeNull()
    expect(parseAgentRunFrame('agent-run.updated', runPayload('101', { revision: -1 }))).toBeNull()
    expect(parseAgentRunFrame('unknown.event', runPayload('101'))).toBeNull()
  })

  it('旧 revision 与重复事件不覆盖状态，终态运行不被迟到的 RUNNING 复活', () => {
    let state = initialAgentRunsState()
    state = applySnapshots(state, [
      snapshot('101', { revision: 3, activity: '正在运行测试', canCancel: false }),
    ])

    // 迟到的低 revision 事件直接忽略
    state = stream(
      state,
      'agent-run.updated',
      runPayload('101', { revision: 2, activity: '旧活动' }),
    )
    expect(state.runs['101'].activity).toBe('正在运行测试')
    expect(state.runs['101'].revision).toBe(3)
    expect(state.runs['101'].canCancel).toBe(false)

    // 正常更新保留已从 REST 获取的 canCancel
    state = stream(
      state,
      'agent-run.updated',
      runPayload('101', { revision: 4, status: 'CANCELLING', activity: '正在停止…' }),
    )
    expect(state.runs['101'].status).toBe('CANCELLING')
    expect(state.runs['101'].canCancel).toBe(false)

    // 进入终态后清空工作区、步骤与活动，且迟到的 RUNNING 无法复活
    state = stream(
      state,
      'agent-run.updated',
      runPayload('101', {
        revision: 5,
        status: 'SUCCEEDED',
        activity: null,
        workspace: null,
        steps: [],
        planAdopted: false,
        currentPlanStep: null,
        planCompletedCount: 0,
        planTotalCount: 0,
        finishedAt: '2026-06-20T03:05:00Z',
      }),
    )
    state = stream(
      state,
      'agent-run.updated',
      runPayload('101', { revision: 6, status: 'RUNNING', activity: '迟到的活跃' }),
    )
    expect(state.runs['101'].status).toBe('SUCCEEDED')
    expect(state.runs['101'].activity).toBeNull()
    expect(state.runs['101'].workspace).toBeNull()
    expect(state.runs['101'].steps).toEqual([])
    expect(listActiveRuns(state)).toEqual([])
  })

  it('已结束步骤不被迟到或重复事件回退回 RUNNING；失败后重试保留两次步骤', () => {
    let state = initialAgentRunsState()
    state = applySnapshots(state, [
      snapshot('101', {
        revision: 2,
        steps: [
          {
            stepId: '101:c1',
            sequence: 1,
            summary: '运行测试',
            status: 'FAILED',
            fromSubagent: false,
            startedAt: '2026-06-20T03:01:03Z',
            finishedAt: '2026-06-20T03:01:05Z',
          },
          {
            stepId: '101:c2',
            sequence: 2,
            summary: '重试运行测试',
            status: 'RUNNING',
            fromSubagent: false,
            startedAt: '2026-06-20T03:01:06Z',
            finishedAt: null,
          },
        ],
      }),
    ])

    state = stream(
      state,
      'agent-run.updated',
      runPayload('101', {
        revision: 3,
        steps: [
          {
            stepId: '101:c1',
            sequence: 1,
            summary: '运行测试',
            status: 'RUNNING',
            fromSubagent: false,
            startedAt: '2026-06-20T03:01:03Z',
            finishedAt: null,
          },
          {
            stepId: '101:c2',
            sequence: 2,
            summary: '重试运行测试',
            status: 'SUCCEEDED',
            fromSubagent: false,
            startedAt: '2026-06-20T03:01:06Z',
            finishedAt: '2026-06-20T03:01:09Z',
          },
          {
            stepId: '102:c3',
            sequence: 3,
            summary: '子 Agent 检查日志',
            status: 'UNKNOWN',
            fromSubagent: true,
            startedAt: '2026-06-20T03:01:10Z',
            finishedAt: '2026-06-20T03:01:11Z',
          },
        ],
      }),
    )

    expect(state.runs['101'].steps.map((step) => [step.stepId, step.status])).toEqual([
      ['101:c1', 'FAILED'],
      ['101:c2', 'SUCCEEDED'],
      ['102:c3', 'UNKNOWN'],
    ])
    expect(state.runs['101'].steps[0].finishedAt).toBe('2026-06-20T03:01:05Z')
  })

  it('重连拉取 activeOnly 快照时移除已结束的旧活跃运行，但保留请求期间新启动的运行', () => {
    let state = initialAgentRunsState()
    state = applySnapshots(state, [snapshot('101', { revision: 2 })])
    const knownBeforeFetch = Object.keys(state.runs)

    // 拉取快照期间，WS 推来了新启动的 102
    state = stream(state, 'agent-run.updated', runPayload('102', { agentId: '8', revision: 1 }))

    // activeOnly 快照只返回空列表：101 在服务端已结束，应退出活跃列表；102 是新到达的，保持活跃
    state = applySnapshots(state, [], { activeOnly: true, knownRunIds: knownBeforeFetch })

    expect(listActiveRuns(state).map((run) => run.runId)).toEqual(['102'])
    expect(state.runs['101'].status).toBe('SUCCEEDED')
    expect(state.runs['101'].workspace).toBeNull()
    expect(state.runs['101'].steps).toEqual([])
  })

  it('非根运行（parentRunId != null）不进入根运行状态', () => {
    const parsed = parseAgentRunSnapshots([
      snapshot('101'),
      snapshot('102', { parentRunId: '101', rootRunId: '101' }),
    ])
    expect(parsed.map((item) => item.runId)).toEqual(['101'])
    expect(
      parseAgentRunFrame('agent-run.updated', runPayload('102', { parentRunId: '101', rootRunId: '101' })),
    ).toBeNull()
  })

  it('runs 按 runId 稳定排序，整体格式错误时报错', () => {
    expect(() => parseAgentRunSnapshots({ data: [] })).toThrow()
    let state = initialAgentRunsState()
    state = applySnapshots(state, [snapshot('102'), snapshot('101')])
    expect(listAgentRuns(state).map((run) => run.runId)).toEqual(['101', '102'])
  })
})

describe('Agent 计划合并与隔离（#61）', () => {
  it('同一会话两个 Agent 独立维护计划；覆盖后只见新清单，空数组清空；运行结束不改写计划', () => {
    let state = initialAgentRunsState()
    state = applySnapshots(state, [
      snapshot('101', { agentId: '7' }),
      snapshot('102', { agentId: '8', agentName: '数据助手' }),
    ])

    state = stream(
      state,
      'agent-plan.updated',
      planPayload('7', {
        revision: 1,
        steps: [
          { content: '梳理需求', status: 'COMPLETED' },
          { content: '实现接口', status: 'IN_PROGRESS' },
          { content: '补充测试', status: 'PENDING' },
        ],
        completedCount: 1,
        totalCount: 3,
      }),
    )
    state = stream(
      state,
      'agent-plan.updated',
      planPayload('8', {
        revision: 1,
        steps: [{ content: '检查图表数据', status: 'IN_PROGRESS' }],
        completedCount: 0,
        totalCount: 1,
      }),
    )

    // 运行失败或取消不自动完成或删除计划
    state = stream(
      state,
      'agent-run.updated',
      runPayload('101', {
        revision: 5,
        status: 'FAILED',
        activity: null,
        workspace: null,
        steps: [],
      }),
    )
    expect(state.plans['7']?.steps).toEqual([
      { content: '梳理需求', status: 'COMPLETED' },
      { content: '实现接口', status: 'IN_PROGRESS' },
      { content: '补充测试', status: 'PENDING' },
    ])
    expect(state.plans['8']?.steps).toEqual([{ content: '检查图表数据', status: 'IN_PROGRESS' }])

    // 迟到的旧 revision 计划事件被忽略
    state = stream(
      state,
      'agent-plan.updated',
      planPayload('7', {
        revision: 2,
        steps: [{ content: '新方案第一步', status: 'PENDING' }],
        completedCount: 0,
        totalCount: 1,
      }),
    )
    state = stream(
      state,
      'agent-plan.updated',
      planPayload('7', {
        revision: 1,
        steps: [{ content: '旧方案', status: 'COMPLETED' }],
        completedCount: 1,
        totalCount: 1,
      }),
    )
    expect(state.plans['7']?.steps).toEqual([{ content: '新方案第一步', status: 'PENDING' }])
    expect(state.plans['7']?.revision).toBe(2)

    // 空清单表示擦除
    state = stream(
      state,
      'agent-plan.updated',
      planPayload('7', { revision: 3, steps: [], completedCount: 0, totalCount: 0 }),
    )
    expect(state.plans['7']?.steps).toEqual([])
    expect(state.plans['7']?.totalCount).toBe(0)
  })

  it('解析计划 REST 响应（单个与列表）并校验非法结构', () => {
    expect(() => parseAgentPlans({ data: [] })).toThrow()
    const list = parseAgentPlans([
      planPayload('7', {
        revision: 2,
        steps: [{ content: '第一步', status: 'IN_PROGRESS' }],
        completedCount: 0,
        totalCount: 1,
      }),
    ])
    expect(list).toHaveLength(1)
    expect(list[0].steps).toEqual([{ content: '第一步', status: 'IN_PROGRESS' }])

    const emptyPlan = parseAgentPlan(
      planPayload('7', { revision: 0, steps: [], completedCount: 0, totalCount: 0, updatedAt: null }),
    )
    expect(emptyPlan.steps).toEqual([])
    expect(emptyPlan.revision).toBe(0)
    expect(emptyPlan.updatedAt).toBeNull()
  })
})
