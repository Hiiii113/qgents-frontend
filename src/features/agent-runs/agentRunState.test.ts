import { describe, expect, it } from 'vitest'
import {
  agentRunsReducer,
  initialAgentRunsState,
  listAgentRuns,
  parseAgentRunFrame,
  parseAgentRunSnapshots,
  type AgentRunsState,
} from './agentRunState'

const identity = { projectId: 'p1', groupId: 'g1', agentId: '7', triggerMessageId: '8801' }

type Extra = Record<string, unknown>

function root(runId: string, extra: Extra = {}) {
  return {
    runId,
    parentRunId: null,
    rootRunId: runId,
    ...identity,
    status: 'RUNNING',
    round: 1,
    ...extra,
  }
}

function snapshot(runId: string, extra: Extra = {}) {
  return {
    ...root(runId),
    revision: 1,
    seq: 0,
    segments: [],
    activity: null,
    result: null,
    createdAt: '2026-06-20T03:01:02.123Z',
    finishedAt: null,
    ...extra,
  }
}

function delta(runId: string, revision: number, seq: number, text: string, extra: Extra = {}) {
  return { ...root(runId), revision, seq, text, ...extra }
}

function updated(runId: string, revision: number, extra: Extra = {}) {
  return { ...root(runId), revision, ...extra }
}

function stream(state: AgentRunsState, frameType: string, payload: unknown): AgentRunsState {
  const event = parseAgentRunFrame(frameType, payload)
  if (!event) throw new Error(`frame did not parse: ${frameType}`)
  return agentRunsReducer(state, { type: 'stream', event })
}

function snapshots(state: AgentRunsState, list: unknown[]): AgentRunsState {
  return agentRunsReducer(state, { type: 'snapshots', snapshots: parseAgentRunSnapshots(list) })
}

function withVisibleTriggers(...ids: string[]): AgentRunsState {
  return agentRunsReducer(initialAgentRunsState(), { type: 'messages', triggerMessageIds: ids })
}

function textOf(state: AgentRunsState, runId: string): string {
  return (state.runs[runId]?.segments ?? []).map((segment) => segment.text).join('|')
}

describe('agent-run 增量与快照合并', () => {
  it('同一触发消息的两个运行各自累加正文，互不覆盖', () => {
    let state = withVisibleTriggers('8801')
    state = snapshots(state, [snapshot('101'), snapshot('102')])
    state = stream(state, 'agent-run.delta', delta('101', 2, 1, '第一个'))
    state = stream(state, 'agent-run.delta', delta('102', 2, 1, '第二个'))

    expect(textOf(state, '101')).toBe('第一个')
    expect(textOf(state, '102')).toBe('第二个')
    expect(state.runs['101'].triggerMessageId).toBe(state.runs['102'].triggerMessageId)
  })

  it('重复与过期 seq 丢弃，不重复拼接正文', () => {
    let state = withVisibleTriggers('8801')
    state = snapshots(state, [snapshot('101')])
    state = stream(state, 'agent-run.delta', delta('101', 2, 1, 'A'))
    state = stream(state, 'agent-run.delta', delta('101', 3, 2, 'B'))
    // 服务端重新投递：revision 更新但 seq 未前进
    state = stream(state, 'agent-run.delta', delta('101', 4, 2, 'B'))
    state = stream(state, 'agent-run.delta', delta('101', 5, 1, 'A'))

    expect(textOf(state, '101')).toBe('AB')
    expect(state.runs['101'].lastSeq).toBe(2)
    expect(state.resyncToken).toBe(0)
  })

  it('seq 跳号时不拼接，交给快照替换后继续接收', () => {
    let state = withVisibleTriggers('8801')
    state = snapshots(state, [snapshot('101')])
    state = stream(state, 'agent-run.delta', delta('101', 2, 1, 'A'))
    state = stream(state, 'agent-run.delta', delta('101', 3, 4, 'D'))

    expect(textOf(state, '101')).toBe('A')
    expect(state.runs['101'].lastSeq).toBe(1)
    expect(state.resyncToken).toBe(1)

    state = stream(state, 'agent-run.snapshot', {
      run: snapshot('101', {
        revision: 4,
        seq: 4,
        activity: '正在思考…',
        segments: [{ round: 1, text: 'ABCD' }],
      }),
    })
    expect(textOf(state, '101')).toBe('ABCD')
    expect(state.runs['101'].lastSeq).toBe(4)
    expect(state.runs['101'].activity).toBe('正在思考…')

    state = stream(state, 'agent-run.delta', delta('101', 5, 5, 'E'))
    expect(textOf(state, '101')).toBe('ABCDE')
  })

  it('seq 更旧但 revision 更新的快照只合并状态，不覆盖已收到的正文', () => {
    let state = withVisibleTriggers('8801')
    state = snapshots(state, [snapshot('101', { seq: 2 })])
    state = stream(state, 'agent-run.delta', delta('101', 2, 3, '新内容'))
    state = stream(state, 'agent-run.snapshot', {
      run: snapshot('101', {
        revision: 3,
        seq: 2,
        round: 2,
        activity: '正在思考…',
        segments: [{ round: 1, text: '旧快照' }],
      }),
    })

    expect(textOf(state, '101')).toBe('新内容')
    expect(state.runs['101'].lastSeq).toBe(3)
    expect(state.runs['101'].round).toBe(2)
    expect(state.runs['101'].revision).toBe(3)
    expect(state.runs['101'].activity).toBe('正在思考…')
  })

  it('每轮一段：round 变化后新段追加，此前正文保留', () => {
    let state = withVisibleTriggers('8801')
    state = snapshots(state, [snapshot('101')])
    state = stream(state, 'agent-run.delta', delta('101', 2, 1, '第一轮'))
    state = stream(state, 'agent-run.updated', updated('101', 3, { round: 2 }))
    state = stream(state, 'agent-run.delta', delta('101', 4, 2, '第二轮', { round: 2 }))

    expect(state.runs['101'].segments).toEqual([
      { round: 1, text: '第一轮' },
      { round: 2, text: '第二轮' },
    ])
    expect(state.runs['101'].round).toBe(2)
  })

  it('停止中收到 RUNNING 的 delta 不会把状态覆盖回运行中', () => {
    let state = withVisibleTriggers('8801')
    state = snapshots(state, [snapshot('101')])
    state = stream(
      state,
      'agent-run.updated',
      updated('101', 2, { status: 'CANCELLING', activity: '正在停止…' }),
    )
    state = stream(state, 'agent-run.delta', delta('101', 3, 1, '停止前的最后一句'))

    expect(state.runs['101'].status).toBe('CANCELLING')
    expect(state.runs['101'].activity).toBe('正在停止…')
    expect(textOf(state, '101')).toBe('停止前的最后一句')
  })
})

describe('动态状态 activity 与 clearText', () => {
  it('updated 只改动态文案，不动已收正文；终态清空 activity', () => {
    let state = withVisibleTriggers('8801')
    state = snapshots(state, [snapshot('101')])
    state = stream(state, 'agent-run.delta', delta('101', 2, 1, '正文'))
    state = stream(
      state,
      'agent-run.updated',
      updated('101', 3, { activity: '正在修改文件…' }),
    )
    expect(state.runs['101'].activity).toBe('正在修改文件…')
    expect(textOf(state, '101')).toBe('正文')

    state = stream(
      state,
      'agent-run.updated',
      updated('101', 4, { activity: '正在思考…' }),
    )
    expect(state.runs['101'].activity).toBe('正在思考…')

    state = stream(
      state,
      'agent-run.updated',
      updated('101', 5, { status: 'SUCCEEDED', activity: null }),
    )
    expect(state.runs['101'].activity).toBeNull()
    expect(textOf(state, '101')).toBe('正文')
  })

  it('clearText 丢弃当前轮过渡文字，保留更早轮次', () => {
    let state = withVisibleTriggers('8801')
    state = snapshots(state, [snapshot('101')])
    state = stream(state, 'agent-run.delta', delta('101', 2, 1, '第一轮正文'))
    state = stream(state, 'agent-run.updated', updated('101', 3, { round: 2 }))
    state = stream(state, 'agent-run.delta', delta('101', 4, 2, '马上调用工具前的过渡', { round: 2 }))
    state = stream(
      state,
      'agent-run.updated',
      updated('101', 5, {
        round: 2,
        activity: 'running command…',
        clearText: true,
      }),
    )

    expect(state.runs['101'].segments).toEqual([{ round: 1, text: '第一轮正文' }])
    expect(state.runs['101'].activity).toBe('running command…')
    expect(state.runs['101'].round).toBe(2)

    state = stream(state, 'agent-run.delta', delta('101', 6, 3, '工具后的最终正文', { round: 2 }))
    expect(state.runs['101'].segments).toEqual([
      { round: 1, text: '第一轮正文' },
      { round: 2, text: '工具后的最终正文' },
    ])
  })

  it('旧 revision 的 clearText 不清正文', () => {
    let state = withVisibleTriggers('8801')
    state = snapshots(state, [snapshot('101')])
    state = stream(state, 'agent-run.delta', delta('101', 5, 1, '最新正文'))
    state = stream(
      state,
      'agent-run.updated',
      updated('101', 3, { activity: '正在查看文件…', clearText: true }),
    )

    expect(textOf(state, '101')).toBe('最新正文')
    expect(state.runs['101'].revision).toBe(5)
  })

  it('快照恢复动态文案；终态快照清空 activity 并保留正文', () => {
    let state = withVisibleTriggers('8801')
    state = stream(state, 'agent-run.snapshot', {
      run: snapshot('101', { activity: '正在查找记忆…' }),
    })
    expect(state.runs['101'].activity).toBe('正在查找记忆…')

    state = stream(state, 'agent-run.delta', delta('101', 2, 1, '流式正文'))
    state = stream(state, 'agent-run.snapshot', {
      run: snapshot('101', {
        revision: 3,
        status: 'SUCCEEDED',
        seq: 1,
        activity: null,
        result: '最终结果',
      }),
    })
    expect(state.runs['101'].status).toBe('SUCCEEDED')
    expect(state.runs['101'].activity).toBeNull()
    expect(textOf(state, '101')).toBe('流式正文')
    expect(state.runs['101'].result).toBe('最终结果')
  })

  it('不再接受工具帧，快照也不再暴露 tools', () => {
    expect(
      parseAgentRunFrame('agent-run.tool-started', {
        ...root('101'),
        revision: 2,
        toolCallId: 'call_a',
        tool: 'run_command',
      }),
    ).toBeNull()
    expect(
      parseAgentRunFrame('agent-run.tool-finished', {
        ...root('101'),
        revision: 3,
        toolCallId: 'call_a',
        tool: 'run_command',
        ok: true,
      }),
    ).toBeNull()

    const parsed = parseAgentRunSnapshots([
      snapshot('101', {
        tools: [{ toolCallId: 'call_a', tool: 'run_command', round: 1, state: 'running' }],
      }),
    ])
    expect(parsed[0]).not.toHaveProperty('tools')
    expect(parsed[0].activity).toBeNull()
  })
})

describe('revision 防旧状态 / 终态恢复', () => {
  it('迟到的初始 REST 快照（round 更低、revision 更低）不复活已完成 root', () => {
    let state = withVisibleTriggers('8801')
    state = snapshots(state, [snapshot('101')])
    state = stream(
      state,
      'agent-run.updated',
      updated('101', 2, { status: 'SUCCEEDED', activity: null }),
    )
    state = stream(state, 'agent-run.snapshot', {
      run: snapshot('101', { revision: 0, round: 0, status: 'RUNNING' }),
    })
    state = stream(state, 'agent-run.updated', updated('101', 1, { status: 'RUNNING' }))

    expect(state.runs['101'].status).toBe('SUCCEEDED')
    expect(state.runs['101'].revision).toBe(2)
  })

  it('断线期间 root 结束：revision=0 的终态快照仍收尾，保留正文并清空状态文案', () => {
    let state = withVisibleTriggers('8801')
    state = snapshots(state, [snapshot('101')])
    state = stream(state, 'agent-run.delta', delta('101', 2, 1, '断线前正文'))
    state = stream(
      state,
      'agent-run.updated',
      updated('101', 3, { activity: '正在修改文件…' }),
    )

    state = stream(state, 'agent-run.snapshot', {
      run: snapshot('101', {
        revision: 0,
        round: 0,
        status: 'FAILED',
        activity: null,
        result: '服务重启，运行已中断',
      }),
    })

    expect(state.runs['101'].status).toBe('FAILED')
    expect(state.runs['101'].result).toBe('服务重启，运行已中断')
    expect(state.runs['101'].activity).toBeNull()
    expect(textOf(state, '101')).toBe('断线前正文')
  })

  it('root 终态的 revision=0 事件同样接受，RUNNING 不能借此复活', () => {
    let state = withVisibleTriggers('8801')
    state = snapshots(state, [snapshot('101', { revision: 5 })])
    state = stream(state, 'agent-run.updated', updated('101', 0, { status: 'FAILED' }))
    expect(state.runs['101'].status).toBe('FAILED')

    state = stream(
      state,
      'agent-run.updated',
      updated('101', 6, { status: 'RUNNING', round: 3, activity: '正在思考…' }),
    )
    expect(state.runs['101'].status).toBe('FAILED')
  })

  it('child 续接后，旧的 child 终态快照（revision 更小）不覆盖新的 RUNNING', () => {
    let state = withVisibleTriggers('8801')
    state = snapshots(state, [
      snapshot('101'),
      snapshot('201', { parentRunId: '101', rootRunId: '101' }),
    ])
    const childScope = { parentRunId: '101', rootRunId: '101' }
    state = stream(state, 'agent-run.delta', delta('201', 2, 1, '上一段', childScope))
    state = stream(
      state,
      'agent-run.updated',
      updated('201', 3, { ...childScope, status: 'SUCCEEDED', activity: null }),
    )
    state = stream(
      state,
      'agent-run.updated',
      updated('201', 4, { ...childScope, status: 'RUNNING', round: 2, activity: '正在思考…' }),
    )
    state = stream(
      state,
      'agent-run.delta',
      delta('201', 5, 2, '续接', { ...childScope, round: 2 }),
    )

    state = stream(state, 'agent-run.snapshot', {
      run: snapshot('201', {
        ...childScope,
        revision: 1,
        status: 'SUCCEEDED',
        seq: 1,
        segments: [{ round: 1, text: '上一段' }],
      }),
    })
    expect(state.runs['201'].status).toBe('RUNNING')
    expect(textOf(state, '201')).toBe('续接')
  })

  it('root 终态不被更高 round 复活，只有 child 能以更高 round 续接并清空旧段', () => {
    let state = withVisibleTriggers('8801')
    state = snapshots(state, [snapshot('101')])
    state = stream(state, 'agent-run.updated', updated('101', 2, { status: 'FAILED' }))
    state = stream(
      state,
      'agent-run.updated',
      updated('101', 3, { status: 'RUNNING', round: 2, activity: '正在思考…' }),
    )
    expect(state.runs['101'].status).toBe('FAILED')

    state = snapshots(state, [snapshot('201', { parentRunId: '101', rootRunId: '101' })])
    state = stream(
      state,
      'agent-run.delta',
      delta('201', 2, 1, '上一段', { parentRunId: '101', rootRunId: '101' }),
    )
    state = stream(
      state,
      'agent-run.updated',
      updated('201', 3, {
        parentRunId: '101',
        rootRunId: '101',
        status: 'SUCCEEDED',
        activity: null,
      }),
    )
    state = stream(
      state,
      'agent-run.updated',
      updated('201', 4, {
        parentRunId: '101',
        rootRunId: '101',
        status: 'RUNNING',
        round: 2,
        activity: '正在思考…',
      }),
    )
    expect(state.runs['201'].status).toBe('RUNNING')
    expect(state.runs['201'].round).toBe(2)
    expect(state.runs['201'].segments).toEqual([])
    expect(state.runs['201'].lastSeq).toBe(1)

    state = stream(
      state,
      'agent-run.delta',
      delta('201', 5, 2, '续接', { parentRunId: '101', rootRunId: '101', round: 2 }),
    )
    expect(textOf(state, '201')).toBe('续接')
  })

  it('终态粘滞：终态后的 delta 与同轮 RUNNING 都不生效', () => {
    let state = withVisibleTriggers('8801')
    state = snapshots(state, [snapshot('101')])
    state = stream(state, 'agent-run.delta', delta('101', 2, 1, '已完成的内容'))
    state = stream(
      state,
      'agent-run.updated',
      updated('101', 3, { status: 'CANCELLED', activity: null }),
    )
    state = stream(
      state,
      'agent-run.updated',
      updated('101', 4, { status: 'RUNNING', round: 1, activity: '正在思考…' }),
    )
    state = stream(state, 'agent-run.delta', delta('101', 5, 2, '迟到'))

    expect(state.runs['101'].status).toBe('CANCELLED')
    expect(state.runs['101'].activity).toBeNull()
    expect(textOf(state, '101')).toBe('已完成的内容')
  })
})

describe('终态、最终消息与刷新中断', () => {
  it('最终消息封存对应根运行与子运行：保留运行数据，后续事件不复活', () => {
    let state = withVisibleTriggers('8801')
    state = snapshots(state, [
      snapshot('101'),
      snapshot('102', { parentRunId: '101', rootRunId: '101' }),
      snapshot('201'),
    ])

    state = agentRunsReducer(state, { type: 'finalize', rootIds: ['101'] })
    expect(Object.keys(state.runs)).toEqual(['101', '102', '201'])

    state = stream(state, 'agent-run.delta', delta('101', 9, 1, '迟到增量'))
    state = stream(state, 'agent-run.snapshot', { run: snapshot('101', { revision: 9 }) })
    expect(Object.keys(state.runs)).toEqual(['101', '102', '201'])
  })

  it('最终消息先到、快照后到：首次插入仍保留运行数据', () => {
    let state = withVisibleTriggers('8801')
    state = agentRunsReducer(state, { type: 'finalize', rootIds: ['101'] })
    expect(state.runs['101']).toBeUndefined()

    state = stream(state, 'agent-run.snapshot', {
      run: snapshot('101', { status: 'SUCCEEDED', result: '已完成' }),
    })
    expect(state.runs['101']?.status).toBe('SUCCEEDED')
    // 封存后仍不接受后续事件改写。
    state = stream(state, 'agent-run.delta', delta('101', 9, 1, '迟到'))
    expect(state.runs['101']?.segments).toEqual([])
  })

  it('刷新后残留 FAILED（服务重启）显示结果：触发消息已加载且无最终消息', () => {
    let state = withVisibleTriggers('8801')
    state = stream(state, 'agent-run.snapshot', {
      run: snapshot('101', { status: 'FAILED', revision: 0, result: '服务重启，运行已中断' }),
    })
    expect(state.runs['101'].status).toBe('FAILED')
    expect(state.runs['101'].result).toBe('服务重启，运行已中断')
    expect(state.runs['101'].activity).toBeNull()

    const unseen = stream(withVisibleTriggers('other'), 'agent-run.snapshot', {
      run: snapshot('102', { status: 'FAILED', revision: 0, result: '服务重启，运行已中断' }),
    })
    expect(unseen.runs['102']).toBeUndefined()

    const empty = stream(withVisibleTriggers('8801'), 'agent-run.snapshot', {
      run: snapshot('103', { status: 'SUCCEEDED', revision: 0 }),
    })
    expect(empty.runs['103']).toBeUndefined()
  })

  it('未知子运行的终态不单独成气泡', () => {
    const state = stream(withVisibleTriggers('8801'), 'agent-run.snapshot', {
      run: snapshot('102', {
        parentRunId: '101',
        rootRunId: '101',
        status: 'SUCCEEDED',
        result: '子任务完成',
      }),
    })
    expect(state.runs).toEqual({})
  })

  it('终态快照保留已流式收到的正文并补上结果', () => {
    let state = withVisibleTriggers('8801')
    state = snapshots(state, [snapshot('101')])
    state = stream(state, 'agent-run.delta', delta('101', 2, 1, '流式正文'))
    state = stream(state, 'agent-run.snapshot', {
      run: snapshot('101', { revision: 3, status: 'SUCCEEDED', seq: 1, result: '最终结果' }),
    })

    expect(textOf(state, '101')).toBe('流式正文')
    expect(state.runs['101'].status).toBe('SUCCEEDED')
    expect(state.runs['101'].result).toBe('最终结果')
  })
})

describe('入口校验', () => {
  it('拒绝缺字段、非整数 round/seq/revision 的事件，不默认成 0', () => {
    expect(parseAgentRunFrame('agent-run.delta', null)).toBeNull()
    expect(parseAgentRunFrame('agent-run.delta', 'not-an-object')).toBeNull()
    expect(parseAgentRunFrame('agent-run.delta', { runId: '1' })).toBeNull()
    expect(parseAgentRunFrame('unknown.event', root('1'))).toBeNull()
    expect(parseAgentRunFrame('agent-run.updated', root('1'))).toBeNull()
    expect(
      parseAgentRunFrame('agent-run.updated', root('1', { round: 1.5, revision: 1 })),
    ).toBeNull()
    expect(parseAgentRunFrame('agent-run.updated', root('1', { round: -1, revision: 1 }))).toBeNull()
    expect(
      parseAgentRunFrame('agent-run.delta', { ...root('1'), seq: 1, text: 'x', revision: 1.5 }),
    ).toBeNull()
    expect(
      parseAgentRunFrame('agent-run.delta', { ...root('1'), seq: 1, text: 'x' }),
    ).toBeNull()
    expect(
      parseAgentRunFrame('agent-run.snapshot', { run: snapshot('1', { seq: undefined }) }),
    ).toBeNull()
  })

  it('updated 的 activity 与 clearText 只在类型正确时生效', () => {
    const withActivity = parseAgentRunFrame(
      'agent-run.updated',
      updated('1', 2, { activity: '正在查看文件…', clearText: true }),
    )
    expect(withActivity).toMatchObject({
      kind: 'updated',
      activity: '正在查看文件…',
      clearText: true,
    })

    const sloppy = parseAgentRunFrame(
      'agent-run.updated',
      updated('1', 2, { activity: 42, clearText: 'yes' }),
    )
    expect(sloppy).toMatchObject({ kind: 'updated', activity: null, clearText: false })
  })

  it('快照数组坏条目跳过，整体形状不对时报错', () => {
    expect(() => parseAgentRunSnapshots({ data: [] })).toThrow()
    expect(parseAgentRunSnapshots([snapshot('101'), { runId: 'bad' }])).toHaveLength(1)
  })

  it('runs 输出按 runId 升序，方便按触发消息分组', () => {
    let state = withVisibleTriggers('8801')
    state = snapshots(state, [snapshot('102'), snapshot('101')])
    expect(listAgentRuns(state).map((run) => run.runId)).toEqual(['101', '102'])
  })
})
