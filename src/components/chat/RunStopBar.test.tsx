import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AgentRun } from '@/features/agent-runs'
import { DEFAULT_WORK_ACTIVITY, buildWorkBarRuns } from './agentRunRows'
import { RunStopBar } from './RunStopBar'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function run(partial: Partial<AgentRun> & { runId: string }): AgentRun {
  return {
    parentRunId: null,
    rootRunId: partial.runId,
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
    activity: DEFAULT_WORK_ACTIVITY,
    planAdopted: false,
    currentPlanStep: null,
    planCompletedCount: 0,
    planTotalCount: 0,
    workspace: null,
    steps: [],
    result: null,
    createdAt: '2026-10-01T00:00:00Z',
    finishedAt: null,
    ...partial,
  }
}

function renderBar(
  runs: AgentRun[],
  options: {
    currentUserId?: string
    isProjectAdmin?: boolean
    selectedRunId?: string | null
    stoppingRunId?: string | null
  } = {},
) {
  const items = buildWorkBarRuns(runs, {
    currentUserId: options.currentUserId ?? 'u1',
    isProjectAdmin: options.isProjectAdmin ?? false,
  })
  const onSelect = vi.fn()
  const onStop = vi.fn()
  const view = render(
    <RunStopBar
      runs={items}
      selectedRunId={options.selectedRunId ?? null}
      stoppingRunId={options.stoppingRunId ?? null}
      onSelect={onSelect}
      onStop={onStop}
    />,
  )
  return { ...view, onSelect, onStop }
}

describe('RunStopBar 输入框上方工作状态条（#61）', () => {
  it('单个根运行直接展示 Agent、计划当前步骤、进度，支持点击查看详情与停止', () => {
    const { onSelect, onStop } = renderBar([
      run({
        runId: '9001',
        agentName: '小助手',
        planAdopted: true,
        currentPlanStep: '重构状态栏',
        planCompletedCount: 2,
        planTotalCount: 4,
        activity: '读取文件 RunStopBar.tsx',
      }),
    ])

    expect(screen.getByText('小助手')).toBeInTheDocument()
    expect(screen.getByText('重构状态栏')).toBeInTheDocument()
    expect(screen.getByText('2/4')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /查看 小助手 运行详情/ }))
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ runId: '9001' }))

    fireEvent.click(screen.getByRole('button', { name: '停止 小助手 的运行' }))
    expect(onStop).toHaveBeenCalledWith(expect.objectContaining({ runId: '9001' }))
    expect(onSelect).toHaveBeenCalledTimes(1)
  })

  it('成员可见性与停止权限分离：无停止权限时仍可见工作状态且可打开详情，但没有停止按钮', () => {
    const { onSelect } = renderBar(
      [
        run({
          runId: '9001',
          agentName: '小助手',
          createdBy: 'u2',
          canCancel: false,
          activity: '运行测试',
        }),
      ],
      { currentUserId: 'u1', isProjectAdmin: false },
    )

    expect(screen.getByText('小助手')).toBeInTheDocument()
    expect(screen.getByText('运行测试')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /停止/ })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: /查看 小助手 运行详情/ }))
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ runId: '9001' }))
  })

  it('多个根运行默认折叠显示数量与展开入口；展开后逐条列出、可切换详情并分别判定停止权限', () => {
    const { onSelect, onStop } = renderBar([
      run({
        runId: '9001',
        agentId: '7',
        agentName: '小助手',
        createdBy: 'u1',
        canCancel: true,
        planAdopted: true,
        currentPlanStep: '修改前端',
        planCompletedCount: 1,
        planTotalCount: 3,
      }),
      run({
        runId: '9002',
        agentId: '8',
        agentName: '数据助手',
        createdBy: 'u2',
        canCancel: false,
        activity: '查询指标',
      }),
    ])

    // 默认折叠：显示数量和展开入口，不直接展开各条详情
    const toggle = screen.getByRole('button', { name: /2 个 Agent 正在工作/ })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText('修改前端')).toBeNull()
    expect(screen.queryByText('查询指标')).toBeNull()

    // 展开后逐条列出
    fireEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('修改前端')).toBeInTheDocument()
    expect(screen.getByText('1/3')).toBeInTheDocument()
    expect(screen.getByText('查询指标')).toBeInTheDocument()

    // 只有有权限的 9001 显示停止按钮
    expect(screen.getByRole('button', { name: '停止 小助手 的运行' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '停止 数据助手 的运行' })).toBeNull()

    // 切换右侧详情
    fireEvent.click(screen.getByRole('button', { name: /查看 数据助手 运行详情/ }))
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ runId: '9002' }))

    fireEvent.click(screen.getByRole('button', { name: '停止 小助手 的运行' }))
    expect(onStop).toHaveBeenCalledWith(expect.objectContaining({ runId: '9001' }))
  })

  it('正在停止时禁用按钮并显示“停止中”，无活跃运行或全部终态时不渲染', () => {
    const { rerender } = renderBar([
      run({ runId: '9001', status: 'CANCELLING', activity: '正在停止…' }),
    ])
    const stopBtn = screen.getByRole('button', { name: '停止中：小助手' })
    expect(stopBtn).toBeDisabled()
    expect(stopBtn).toHaveTextContent('停止中')

    rerender(
      <RunStopBar
        runs={buildWorkBarRuns([run({ runId: '9001', status: 'SUCCEEDED', activity: null })])}
        onSelect={vi.fn()}
        onStop={vi.fn()}
      />,
    )
    expect(screen.queryByRole('region', { name: 'Agent 工作状态' })).toBeNull()
  })
})
