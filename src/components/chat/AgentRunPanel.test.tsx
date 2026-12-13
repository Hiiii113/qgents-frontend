import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AgentPlan, AgentRun } from '@/features/agent-runs'
import { AgentRunPanel } from './AgentRunPanel'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

function activeRun(extra: Partial<AgentRun> = {}): AgentRun {
  return {
    runId: '9001',
    parentRunId: null,
    rootRunId: '9001',
    projectId: 'p1',
    topicId: 'g1',
    agentId: '7',
    agentName: '小助手',
    agentAvatarUrl: null,
    triggerMessageId: 'm1',
    createdBy: 'u1',
    canCancel: true,
    status: 'RUNNING',
    failureCode: null,
    round: 1,
    rounds: 0,
    promptTokens: 0,
    cachedTokens: 0,
    cacheHitRate: 0,
    revision: 1,
    activity: '运行测试',
    planAdopted: true,
    currentPlanStep: '实现右侧面板',
    planCompletedCount: 1,
    planTotalCount: 3,
    workspace: { workspaceId: 'w1', name: '默认工作区', isDefault: true },
    steps: [
      {
        stepId: '9001:c1',
        sequence: 1,
        summary: '读取配置文件',
        status: 'SUCCEEDED',
        fromSubagent: false,
        startedAt: '2026-10-01T00:00:01Z',
        finishedAt: '2026-10-01T00:00:02Z',
      },
      {
        stepId: '9001:c2',
        sequence: 2,
        summary: '运行单元测试',
        status: 'FAILED',
        fromSubagent: false,
        startedAt: '2026-10-01T00:00:03Z',
        finishedAt: '2026-10-01T00:00:05Z',
      },
      {
        stepId: '9001:c3',
        sequence: 3,
        summary: '重试运行单元测试',
        status: 'RUNNING',
        fromSubagent: false,
        startedAt: '2026-10-01T00:00:06Z',
        finishedAt: null,
      },
      {
        stepId: '9002:c4',
        sequence: 4,
        summary: '检查日志输出',
        status: 'UNKNOWN',
        fromSubagent: true,
        startedAt: '2026-10-01T00:00:07Z',
        finishedAt: '2026-10-01T00:00:08Z',
      },
      {
        stepId: '9002:c5',
        sequence: 5,
        summary: '中断子任务',
        status: 'CANCELLED',
        fromSubagent: true,
        startedAt: '2026-10-01T00:00:09Z',
        finishedAt: '2026-10-01T00:00:10Z',
      },
    ],
    result: null,
    createdAt: '2026-10-01T00:00:00Z',
    finishedAt: null,
    ...extra,
  }
}

function agentPlan(extra: Partial<AgentPlan> = {}): AgentPlan {
  return {
    projectId: 'p1',
    topicId: 'g1',
    agentId: '7',
    agentName: '小助手',
    agentAvatarUrl: null,
    steps: [
      { content: '梳理接口契约', status: 'COMPLETED' },
      { content: '实现右侧面板', status: 'IN_PROGRESS' },
      { content: '补齐集成测试', status: 'PENDING' },
    ],
    completedCount: 1,
    totalCount: 3,
    revision: 2,
    updatedAt: '2026-10-01T00:00:10Z',
    ...extra,
  }
}

const agent = { agentId: '7', agentName: '小助手', agentAvatarUrl: null }

describe('AgentRunPanel 右侧运行详情与计划面板（#61）', () => {
  it('运行中展示 Agent、耗时、实际工作区、只读计划和不可展开的执行步骤（含失败重试、未知、取消与子 Agent）', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-10-01T00:01:05Z'))
    const onStop = vi.fn()
    const { container } = render(
      <AgentRunPanel
        agent={agent}
        activeRun={activeRun()}
        plan={agentPlan()}
        canStop
        onStop={onStop}
        onClose={vi.fn()}
      />,
    )

    expect(screen.getByText('小助手')).toBeInTheDocument()
    expect(screen.getByText('运行中')).toBeInTheDocument()
    expect(screen.getByText('1m 05s')).toBeInTheDocument()
    expect(screen.getByText('默认工作区')).toBeInTheDocument()

    // 计划与进度
    expect(screen.getByText('1/3')).toBeInTheDocument()
    expect(screen.getByText('梳理接口契约')).toBeInTheDocument()
    expect(screen.getByText('实现右侧面板')).toBeInTheDocument()
    expect(screen.getByText('补齐集成测试')).toBeInTheDocument()

    // 执行步骤状态口径与不可展开
    const stepItems = container.querySelectorAll('[data-step-id]')
    expect(stepItems).toHaveLength(5)
    expect(stepItems[0]).toHaveAttribute('data-step-status', 'SUCCEEDED')
    expect(stepItems[1]).toHaveAttribute('data-step-status', 'FAILED')
    expect(stepItems[2]).toHaveAttribute('data-step-status', 'RUNNING')
    expect(stepItems[3]).toHaveAttribute('data-step-status', 'UNKNOWN')
    expect(stepItems[4]).toHaveAttribute('data-step-status', 'CANCELLED')
    expect(container.querySelector('.run-steps button, .run-steps details')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: '停止 小助手 的运行' }))
    expect(onStop).toHaveBeenCalledWith(expect.objectContaining({ runId: '9001' }))
  })

  it('未使用工作区且无计划时不虚构工作区与计划信息', () => {
    render(
      <AgentRunPanel
        agent={agent}
        activeRun={activeRun({ workspace: null, planAdopted: false, steps: [] })}
        plan={agentPlan({ steps: [], completedCount: 0, totalCount: 0 })}
        onClose={vi.fn()}
      />,
    )

    expect(screen.queryByText('工作区')).toBeNull()
    expect(screen.queryByText('默认工作区')).toBeNull()
    expect(screen.queryByText('计划')).toBeNull()
    expect(screen.getByText('执行步骤')).toBeInTheDocument()
  })

  it('运行结束后面板切换为仅显示当前计划，不再出现工作区、耗时或执行步骤，未完成计划保留真实状态', () => {
    const plan = agentPlan()
    const { rerender } = render(
      <AgentRunPanel
        agent={agent}
        activeRun={activeRun()}
        plan={plan}
        onClose={vi.fn()}
      />,
    )
    expect(screen.getByText('默认工作区')).toBeInTheDocument()
    expect(screen.getByText('读取配置文件')).toBeInTheDocument()

    rerender(
      <AgentRunPanel
        agent={agent}
        activeRun={null}
        plan={plan}
        onClose={vi.fn()}
      />,
    )

    expect(screen.queryByText('默认工作区')).toBeNull()
    expect(screen.queryByText('工作区')).toBeNull()
    expect(screen.queryByText('执行步骤')).toBeNull()
    expect(screen.queryByText('读取配置文件')).toBeNull()
    expect(screen.queryByText('运行中')).toBeNull()

    // 未完成步骤保留真实状态
    expect(screen.getByText('梳理接口契约')).toBeInTheDocument()
    expect(screen.getByText('实现右侧面板')).toBeInTheDocument()
    expect(screen.getByText('补齐集成测试')).toBeInTheDocument()
    expect(screen.getByText('1/3')).toBeInTheDocument()
  })

  it('结束后打开空计划显示空态；计划覆盖后只显示新清单', () => {
    const { rerender } = render(
      <AgentRunPanel
        agent={agent}
        activeRun={null}
        plan={agentPlan({ steps: [], completedCount: 0, totalCount: 0 })}
        onClose={vi.fn()}
      />,
    )
    expect(screen.getByText('暂无计划')).toBeInTheDocument()

    rerender(
      <AgentRunPanel
        agent={agent}
        activeRun={null}
        plan={agentPlan({
          revision: 3,
          steps: [{ content: '全新的计划步骤', status: 'PENDING' }],
          completedCount: 0,
          totalCount: 1,
        })}
        onClose={vi.fn()}
      />,
    )
    expect(screen.queryByText('暂无计划')).toBeNull()
    expect(screen.getByText('全新的计划步骤')).toBeInTheDocument()
    expect(screen.queryByText('梳理接口契约')).toBeNull()
  })
})
