import { describe, expect, it } from 'vitest'
import type { AgentRun } from '@/features/agent-runs'
import type { ChatMessage } from '@/types/chat'
import {
  DEFAULT_WORK_ACTIVITY,
  agentRunStates,
  buildChatEntries,
  buildWorkBarRuns,
  canStopRun,
  workProgress,
  workSummary,
} from './agentRunRows'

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

function message(id: string, extra: Partial<ChatMessage> = {}): ChatMessage {
  return {
    id,
    topicId: 'g1',
    sequence: 1,
    type: 'TEXT',
    content: { text: id },
    senderType: 'USER',
    senderName: '陈同学',
    createdAt: '2026-10-01T00:00:00Z',
    ...extra,
  }
}

describe('整条消息列表条目（#61）', () => {
  it('只输出正式消息并按日期插入分割线，不注入临时运行气泡', () => {
    const entries = buildChatEntries([
      message('m1', { createdAt: '2026-10-01T01:00:00Z' }),
      message('m2', {
        senderType: 'AGENT',
        senderId: '7',
        senderName: '小助手',
        content: { text: '我将按三步完成迁移' },
        createdAt: '2026-10-01T01:05:00Z',
      }),
      message('m3', {
        senderType: 'AGENT',
        senderId: '7',
        senderName: '小助手',
        content: { text: '迁移已完成' },
        clientMessageId: 'qgent-reply:9001',
        createdAt: '2026-10-02T01:05:00Z',
      }),
    ])

    expect(entries.map((entry) => [entry.key, entry.showDate])).toEqual([
      ['m1', true],
      ['m2', false],
      ['m3', true],
    ])
  })
})

describe('工作状态条文案、进度与权限分离（#61）', () => {
  it('优先展示本次采用的计划当前步骤；未采用旧计划时不误报旧步骤，回落到实际活动或默认文案', () => {
    expect(
      workSummary(
        run({
          runId: '1',
          planAdopted: true,
          currentPlanStep: '重构消息流',
          activity: '读取文件 ChatPanel.tsx',
        }),
      ),
    ).toBe('重构消息流')

    // 小任务未采用旧计划时，不展示旧计划步骤
    expect(
      workSummary(
        run({
          runId: '2',
          planAdopted: false,
          currentPlanStep: '历史旧步骤',
          activity: '运行测试',
        }),
      ),
    ).toBe('运行测试')

    expect(workSummary(run({ runId: '3', activity: null }))).toBe(DEFAULT_WORK_ACTIVITY)

    // 正在停止优先
    expect(
      workSummary(
        run({
          runId: '4',
          status: 'CANCELLING',
          planAdopted: true,
          currentPlanStep: '重构消息流',
          activity: '正在停止…',
        }),
      ),
    ).toBe('正在停止…')
  })

  it('进度仅在本次运行采用非空计划时返回完成数与总数', () => {
    expect(
      workProgress(
        run({ runId: '1', planAdopted: true, planCompletedCount: 2, planTotalCount: 5 }),
      ),
    ).toEqual({ completed: 2, total: 5 })
    expect(
      workProgress(
        run({ runId: '2', planAdopted: false, planCompletedCount: 2, planTotalCount: 5 }),
      ),
    ).toBeNull()
    expect(
      workProgress(
        run({ runId: '3', planAdopted: true, planCompletedCount: 0, planTotalCount: 0 }),
      ),
    ).toBeNull()
  })

  it('可见性面向所有会话成员，停止权限按 canCancel / 发起人 / 项目管理员独立判定', () => {
    const runs = [
      run({ runId: '9001', createdBy: 'u2', canCancel: false, agentId: '7', agentName: '小助手' }),
      run({ runId: '9002', createdBy: 'u1', agentId: '8', agentName: '数据助手' }),
      run({ runId: '9003', status: 'SUCCEEDED', activity: null }),
    ]

    const memberView = buildWorkBarRuns(runs, { currentUserId: 'u1', isProjectAdmin: false })
    expect(memberView.map((item) => [item.run.runId, item.canStop])).toEqual([
      ['9001', false],
      ['9002', true],
    ])

    // WS 帧不含 canCancel 时：项目管理员也可停止他人触发的运行
    expect(canStopRun(run({ runId: '9004', createdBy: 'u2' }), 'u1', false)).toBe(false)
    expect(canStopRun(run({ runId: '9004', createdBy: 'u2' }), 'u1', true)).toBe(true)
    expect(canStopRun(run({ runId: '9004', createdBy: 'u2', canCancel: false }), 'u1', true)).toBe(
      false,
    )
  })
})

describe('agentRunStates 成员列表运行状态', () => {
  it('按 agentId 汇总活跃根运行状态与文案，终态不计入', () => {
    const states = agentRunStates([
      run({
        runId: '9001',
        agentId: 'a1',
        planAdopted: true,
        currentPlanStep: '联调登录接口',
        activity: '运行测试',
      }),
      run({ runId: '9002', agentId: 'a2', status: 'CANCELLING', activity: '正在停止…' }),
      run({ runId: '9003', agentId: 'a3', status: 'SUCCEEDED', activity: null }),
    ])
    expect(states.get('a1')).toEqual({ canStop: false, status: 'RUNNING', activity: '联调登录接口' })
    expect(states.get('a2')).toEqual({ canStop: false, status: 'CANCELLING', activity: '正在停止…' })
    expect(states.has('a3')).toBe(false)
  })
})
