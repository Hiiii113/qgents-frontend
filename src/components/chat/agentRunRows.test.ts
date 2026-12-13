import { describe, expect, it } from 'vitest'
import type { AgentRun } from '@/features/agent-runs'
import type { ChatMessage } from '@/types/chat'
import {
  DEFAULT_ACTIVITY,
  agentRunStates,
  buildChatEntries,
  groupActivity,
  groupRunsByRoot,
  stoppableRuns,
  streamingText,
} from './agentRunRows'

function run(partial: Partial<AgentRun> & { runId: string; rootRunId: string }): AgentRun {
  return {
    parentRunId: null,
    projectId: 'p1',
    topicId: 'g1',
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

function textFor(partial: Partial<AgentRun>): string {
  const group = groupRunsByRoot([run({ runId: '9001', rootRunId: '9001', ...partial })]).get('9001')!
  return streamingText(group)
}

function activityFor(partial: Partial<AgentRun>): string | null {
  const group = groupRunsByRoot([run({ runId: '9001', rootRunId: '9001', ...partial })]).get('9001')!
  return groupActivity(group)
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

function reply(id: string, rootRunId: string): ChatMessage {
  return message(id, {
    senderType: 'AGENT',
    senderName: '小助手',
    clientMessageId: `qgent-reply:${rootRunId}`,
  })
}

describe('按根运行归组', () => {
  it('根运行排在最前，子运行按 runId 跟在后面', () => {
    const groups = groupRunsByRoot([
      run({ runId: '9003', rootRunId: '9001', parentRunId: '9001' }),
      run({ runId: '9001', rootRunId: '9001' }),
      run({ runId: '9002', rootRunId: '9001', parentRunId: '9001', agentId: '8' }),
    ])
    expect([...groups.keys()]).toEqual(['9001'])
    const group = groups.get('9001')
    expect(group?.runs.map((item) => item.runId)).toEqual(['9001', '9002', '9003'])
    expect(group?.triggerMessageId).toBe('m1')
  })

  it('同一触发消息 @ 多个 Agent 时按 rootRunId 各自成组，互不混在一起', () => {
    const groups = groupRunsByRoot([
      run({ runId: '9010', rootRunId: '9010', agentId: '8' }),
      run({ runId: '9001', rootRunId: '9001' }),
      run({ runId: '9002', rootRunId: '9001', parentRunId: '9001' }),
    ])
    expect([...groups.keys()]).toEqual(['9010', '9001'])
    expect(groups.get('9001')?.runs).toHaveLength(2)
    expect(groups.get('9010')?.runs).toHaveLength(1)
  })
})

describe('消息列表条目', () => {
  it('没有最终消息的根运行紧跟触发消息插入，键为 run:<rootRunId>', () => {
    const messages = [message('m1'), message('m2')]
    const entries = buildChatEntries(
      messages,
      groupRunsByRoot([
        run({ runId: '9001', rootRunId: '9001', triggerMessageId: 'm1' }),
        run({ runId: '9002', rootRunId: '9001', parentRunId: '9001', triggerMessageId: 'm1' }),
      ]),
    )
    expect(entries.map((entry) => entry.key)).toEqual(['m1', 'run:9001', 'm2'])
    const pending = entries[1]
    expect(pending.kind).toBe('run')
    if (pending.kind === 'run')
      expect(pending.group.runs.map((item) => item.runId)).toEqual(['9001', '9002'])
  })

  it('多个 Agent 各自待在自己的触发消息后面', () => {
    const messages = [message('m1'), message('m2'), message('m3')]
    const entries = buildChatEntries(
      messages,
      groupRunsByRoot([
        run({ runId: '9010', rootRunId: '9010', triggerMessageId: 'm2', agentId: '8' }),
        run({ runId: '9001', rootRunId: '9001', triggerMessageId: 'm1' }),
      ]),
    )
    expect(entries.map((entry) => entry.key)).toEqual(['m1', 'run:9001', 'm2', 'run:9010', 'm3'])
  })

  it('同一触发消息下多个根运行按 rootRunId 稳定排序', () => {
    const entries = buildChatEntries(
      [message('m1')],
      groupRunsByRoot([
        run({ runId: '9010', rootRunId: '9010', triggerMessageId: 'm1', agentId: '8' }),
        run({ runId: '9001', rootRunId: '9001', triggerMessageId: 'm1' }),
      ]),
    )
    expect(entries.map((entry) => entry.key)).toEqual(['m1', 'run:9001', 'run:9010'])
  })

  it('最终消息入库后不再插入进行中行，避免同一根运行出现两遍', () => {
    const messages = [message('m1'), reply('r1', '9001')]
    const entries = buildChatEntries(
      messages,
      groupRunsByRoot([run({ runId: '9001', rootRunId: '9001', triggerMessageId: 'm1' })]),
    )
    expect(entries.map((entry) => entry.key)).toEqual(['m1', 'r1'])
    expect(entries.every((entry) => entry.kind === 'message')).toBe(true)
  })

  it('另一个根运行交接后，剩下的 Agent 仍然待在自己的触发消息后面', () => {
    const messages = [message('m1'), reply('r1', '9001'), message('m2')]
    const entries = buildChatEntries(
      messages,
      groupRunsByRoot([
        run({ runId: '9001', rootRunId: '9001', triggerMessageId: 'm1' }),
        run({ runId: '9010', rootRunId: '9010', triggerMessageId: 'm2', agentId: '8' }),
      ]),
    )
    expect(entries.map((entry) => entry.key)).toEqual(['m1', 'r1', 'm2', 'run:9010'])
  })

  it('触发消息不在当前消息列表里时不凭空插入进行中行', () => {
    const entries = buildChatEntries(
      [message('m1')],
      groupRunsByRoot([run({ runId: '9001', rootRunId: '9001', triggerMessageId: 'm0' })]),
    )
    expect(entries.map((entry) => entry.key)).toEqual(['m1'])
  })
})

describe('流式正文', () => {
  it('优先展示还在跑的运行的分段', () => {
    const group = groupRunsByRoot([
      run({
        runId: '9001',
        rootRunId: '9001',
        status: 'SUCCEEDED',
        segments: [{ round: 1, text: '根运行正文' }],
      }),
      run({
        runId: '9002',
        rootRunId: '9001',
        parentRunId: '9001',
        segments: [{ round: 1, text: '子 Agent 正文' }],
      }),
    ]).get('9001')
    expect(group && streamingText(group)).toBe('子 Agent 正文')
  })

  it('运行都结束后保留最后一段已收到的正文，最终消息到达前不闪空白', () => {
    const group = groupRunsByRoot([
      run({
        runId: '9001',
        rootRunId: '9001',
        status: 'SUCCEEDED',
        segments: [
          { round: 1, text: '第一段' },
          { round: 2, text: '第二段' },
        ],
        round: 2,
      }),
    ]).get('9001')
    expect(group && streamingText(group)).toBe('第二段')
  })

  it('只取当前轮正文：旧轮汇报不会冒充最终正文', () => {
    expect(
      textFor({
        round: 3,
        segments: [
          { round: 2, text: '继续验证' },
          { round: 3, text: '最终' },
          { round: 1, text: '先读取文件' },
          { round: 3, text: '正文\n' },
        ],
      }),
    ).toBe('最终正文\n')
  })

  it('新一轮 updated 后还没有 delta 时，旧轮正文不再显示，状态行重新出现', () => {
    expect(
      textFor({
        round: 2,
        segments: [{ round: 1, text: '中间汇报' }],
        activity: DEFAULT_ACTIVITY,
      }),
    ).toBe('')
    expect(activityFor({ round: 2, segments: [{ round: 1, text: '中间汇报' }] })).toBe(
      DEFAULT_ACTIVITY,
    )
  })

  it('子 Agent 还没吐字时不遮住根运行已经流出的正文', () => {
    const group = groupRunsByRoot([
      run({ runId: '9001', rootRunId: '9001', segments: [{ round: 1, text: '根运行正文' }] }),
      run({
        runId: '9002',
        rootRunId: '9001',
        parentRunId: '9001',
        segments: [],
      }),
    ]).get('9001')!
    expect(streamingText(group)).toBe('根运行正文')
  })

  it('同轮多个片段的顺序和原始空白保持不变', () => {
    expect(
      textFor({
        segments: [
          { round: 1, text: '  正在' },
          { round: 1, text: '回答\n下一行' },
        ],
      }),
    ).toBe('  正在回答\n下一行')
  })

  it.each(['', '  \n\t'])('当前轮只有空白 %j 时返回空串，不回退到旧轮文本', (text) => {
    expect(
      textFor({
        round: 2,
        segments: [{ round: 1, text: '中间汇报' }, { round: 2, text }],
      }),
    ).toBe('')
  })

  it('终态快照 round=0 时退回最大分段轮次，仍能展示正文', () => {
    expect(
      textFor({
        round: 0,
        status: 'SUCCEEDED',
        segments: [
          { round: 1, text: '旧文本' },
          { round: 2, text: '最终正文' },
        ],
      }),
    ).toBe('最终正文')
  })

  it('没有任何正文时返回空串', () => {
    const group = groupRunsByRoot([run({ runId: '9001', rootRunId: '9001' })]).get('9001')
    expect(group && streamingText(group)).toBe('')
  })
})

describe('整组动态状态', () => {
  it('无文案时回落到默认“正在思考…”', () => {
    expect(activityFor({ activity: null })).toBe(DEFAULT_ACTIVITY)
  })

  it('优先显示活跃运行里最新的非默认文案', () => {
    const group = groupRunsByRoot([
      run({ runId: '9001', rootRunId: '9001', activity: 'running command…' }),
      run({
        runId: '9002',
        rootRunId: '9001',
        parentRunId: '9001',
        activity: DEFAULT_ACTIVITY,
      }),
    ]).get('9001')!
    expect(groupActivity(group)).toBe('running command…')
  })

  it('正在停止优先于其它活跃运行的状态', () => {
    const group = groupRunsByRoot([
      run({ runId: '9001', rootRunId: '9001', activity: '正在修改文件…' }),
      run({
        runId: '9002',
        rootRunId: '9001',
        parentRunId: '9001',
        status: 'CANCELLING',
        activity: null,
      }),
    ]).get('9001')!
    expect(groupActivity(group)).toBe('正在停止…')
  })

  it('全部结束时没有动态状态', () => {
    const group = groupRunsByRoot([
      run({ runId: '9001', rootRunId: '9001', status: 'SUCCEEDED', activity: null }),
      run({
        runId: '9002',
        rootRunId: '9001',
        parentRunId: '9001',
        status: 'FAILED',
        activity: null,
      }),
    ]).get('9001')!
    expect(groupActivity(group)).toBeNull()
  })
})

describe('stoppableRuns 停止条要列出的运行', () => {
  const names = new Map([['7', '小助手']])

  it('只列出还在跑、触发消息在场的根运行', () => {
    const messages = [message('m1'), message('m2')]
    const groups = groupRunsByRoot([
      run({ runId: '9001', rootRunId: '9001', triggerMessageId: 'm1' }),
      run({
        runId: '9010',
        rootRunId: '9010',
        triggerMessageId: 'm2',
        status: 'SUCCEEDED',
        activity: null,
      }),
    ])
    const result = stoppableRuns(messages, groups, () => true, names)
    expect(result).toHaveLength(1)
    expect(result[0].trigger.id).toBe('m1')
    expect(result[0].agentName).toBe('小助手')
  })

  it('最终消息已落库的根运行不再列出', () => {
    const messages = [message('m1'), reply('r1', '9001')]
    const groups = groupRunsByRoot([run({ runId: '9001', rootRunId: '9001' })])
    expect(stoppableRuns(messages, groups, () => true, names)).toHaveLength(0)
  })

  it('没有停止权限时不列出', () => {
    const messages = [message('m1')]
    const groups = groupRunsByRoot([run({ runId: '9001', rootRunId: '9001' })])
    expect(stoppableRuns(messages, groups, () => false, names)).toHaveLength(0)
  })
})

describe('agentRunStates 成员列表运行状态', () => {
  it('按 agentId 汇总当前 Topic 的运行中与停止中状态，已回复或终态不计入', () => {
    const messages = [message('m1'), reply('r3', '9003')]
    const groups = groupRunsByRoot([
      run({ runId: '9001', rootRunId: '9001', agentId: 'a1', activity: '正在联调登录接口…' }),
      run({
        runId: '9002',
        rootRunId: '9002',
        agentId: 'a2',
        status: 'CANCELLING',
        activity: '正在停止…',
      }),
      run({ runId: '9003', rootRunId: '9003', agentId: 'a3', status: 'RUNNING' }),
      run({ runId: '9004', rootRunId: '9004', agentId: 'a4', status: 'CANCELLED', activity: null }),
    ])

    const states = agentRunStates(messages, groups)
    expect(states.get('a1')).toEqual({ status: 'RUNNING', activity: '正在联调登录接口…' })
    expect(states.get('a2')).toEqual({ status: 'CANCELLING', activity: '正在停止…' })
    expect(states.has('a3')).toBe(false)
    expect(states.has('a4')).toBe(false)
  })
})
