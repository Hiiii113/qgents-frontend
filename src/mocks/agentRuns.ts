import { http, HttpResponse } from 'msw'
import { projectAgents } from './agents'
import type { AgentRunSegment, AgentRunStatus } from '@/features/agent-runs'

/**
 * Mock 演示用的 Agent 运行：固定群 901（project '2'）。
 * 与聊天 mock 的 seedAgentRunDemo() 共用群/触发消息 ID。
 * mock 没有 WS 端点：演示由 REST 快照请求启动，前端在 WS 未连接时按 1s 轮询快照推进。
 */
export const AGENT_RUN_DEMO = {
  projectId: '2',
  topicId: '901',
  triggerMessageId: '9011',
} as const

const ROOT_RUN_ID = '9001'
const CHILD_RUN_ID = '9002'
const STEP_MS = 300
const THINKING = '正在思考…'

type RunEvent = Record<string, unknown>

interface DemoLive {
  status: AgentRunStatus
  round: number
  seq: number
  revision: number
  segments: AgentRunSegment[]
  activity: string | null
  result: string | null
  createdAt: string
}

function createLive(): DemoLive {
  return {
    status: 'RUNNING',
    round: 1,
    seq: 0,
    revision: 0,
    segments: [],
    activity: THINKING,
    result: null,
    createdAt: new Date().toISOString(),
  }
}

/** 演示运行的当前真状态：每次 REST 快照都读它，重新进入不会回到假的 RUNNING。 */
const demo = {
  started: false,
  cancelled: false,
  generation: 0,
  root: createLive(),
  child: createLive(),
}

/** 仅 mock 测试使用：复位演示状态并让仍在跑的播放循环失效。 */
export function resetAgentRunDemo(): void {
  demo.generation += 1
  demo.started = false
  demo.cancelled = false
  Object.assign(demo.root, createLive())
  Object.assign(demo.child, createLive())
}

function liveOf(runId: string): DemoLive {
  return runId === ROOT_RUN_ID ? demo.root : demo.child
}

function parentOf(runId: string): string | null {
  return runId === CHILD_RUN_ID ? ROOT_RUN_ID : null
}

function demoAgentId(): string {
  return projectAgents(AGENT_RUN_DEMO.projectId).find((agent) => agent.defaultAgent)?.id ?? ''
}

function liveEvent(runId: string): RunEvent {
  const live = liveOf(runId)
  return {
    runId,
    parentRunId: parentOf(runId),
    rootRunId: ROOT_RUN_ID,
    projectId: AGENT_RUN_DEMO.projectId,
    topicId: AGENT_RUN_DEMO.topicId,
    agentId: demoAgentId(),
    triggerMessageId: AGENT_RUN_DEMO.triggerMessageId,
    status: live.status,
    round: live.round,
    revision: live.revision,
  }
}

function snapshotOf(runId: string): RunEvent {
  const live = liveOf(runId)
  return {
    ...liveEvent(runId),
    seq: live.seq,
    segments: live.segments,
    activity: live.activity,
    result: live.result,
    createdAt: live.createdAt,
    finishedAt: null,
  }
}

function appendDelta(runId: string, text: string): RunEvent {
  const live = liveOf(runId)
  live.revision += 1
  live.seq += 1
  const segment = live.segments.find((item) => item.round === live.round)
  if (segment) segment.text += text
  else live.segments.push({ round: live.round, text })
  return liveEvent(runId)
}

/**
 * 与后端 toolStarted 对齐：切到工具状态，并作废当轮已吐出的过渡文字。
 * 工具明细不再下发前端，演示只保留一行动态状态。
 */
function startActivity(runId: string, activity: string): void {
  const live = liveOf(runId)
  live.revision += 1
  live.activity = activity
  live.segments = live.segments.filter((segment) => segment.round !== live.round)
}

function setActivity(runId: string, activity: string): void {
  const live = liveOf(runId)
  live.revision += 1
  live.activity = activity
}

function startRound(runId: string, round: number): void {
  const live = liveOf(runId)
  live.round = round
  live.revision += 1
}

function finishRun(runId: string, status: AgentRunStatus, result: string | null = null): void {
  const live = liveOf(runId)
  live.status = status
  live.revision += 1
  live.activity = null
  if (result) live.result = result
}

const wait = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms)
  })

/** 只播一次；轮询拿到的快照被动跟随推进，重新进入不会从头重放。 */
async function playDemo(generation: number): Promise<void> {
  const alive = () => generation === demo.generation && !demo.cancelled
  await wait(STEP_MS)
  if (!alive()) return
  appendDelta(ROOT_RUN_ID, '我先看一下仓库结构和消息渲染，确认流式运行应该挂在哪里。')
  await wait(STEP_MS)
  if (!alive()) return

  startActivity(ROOT_RUN_ID, 'running command…')
  appendDelta(CHILD_RUN_ID, '子任务：检查虚拟列表在动态高度消息下的定位。')
  await wait(STEP_MS)
  if (!alive()) return

  setActivity(ROOT_RUN_ID, THINKING)
  startRound(ROOT_RUN_ID, 2)
  await wait(STEP_MS)
  if (!alive()) return

  appendDelta(ROOT_RUN_ID, '确认了：运行进度要紧跟触发消息，并复用真实的 Markdown 渲染。')
  startActivity(CHILD_RUN_ID, '正在查看文件…')
  await wait(STEP_MS)
  if (!alive()) return

  setActivity(CHILD_RUN_ID, THINKING)
  appendDelta(CHILD_RUN_ID, '虚拟列表已按消息 ID 定位，新增长度不会打断阅读位置。')
  finishRun(CHILD_RUN_ID, 'SUCCEEDED')
  await wait(STEP_MS)
  if (!alive()) return

  appendDelta(
    ROOT_RUN_ID,
    '\n\n建议：先按 runId 渲染临时气泡，最终消息到达后由 clientMessageId 替换。',
  )
  finishRun(
    ROOT_RUN_ID,
    'SUCCEEDED',
    '建议：先按 runId 渲染临时气泡，最终消息到达后由 clientMessageId 替换。',
  )
  await wait(STEP_MS)
  if (!alive()) return
  await appendFinalMessage(
    '**已完成**：先按 runId 渲染临时气泡，最终消息到达后由 clientMessageId 替换。',
  )
}

/** 停止演示流：root/child 置 CANCELLED 并清空动态状态；cancelledRuns 按触发消息的根运行计。 */
function cancelDemo(): number {
  demo.cancelled = true
  const cancel = (runId: string): boolean => {
    const live = liveOf(runId)
    if (live.status !== 'RUNNING' && live.status !== 'CANCELLING') return false
    live.status = 'CANCELLED'
    live.revision += 1
    live.activity = null
    return true
  }
  const rootCancelled = cancel(ROOT_RUN_ID)
  cancel(CHILD_RUN_ID)
  return rootCancelled ? 1 : 0
}

interface DemoReplyInput {
  rootRunId: string
  agentId: string
  agentName: string
  text: string
}

/**
 * 聊天 mock 的 appendDemoReply 由聊天侧提供（固定演示群 901）。
 * 懒加载 + 可选调用：两边 worktree 独立时可各自编译，合入后演示自动替换临时气泡。
 */
async function appendFinalMessage(text: string): Promise<void> {
  const module = (await import('./projectChat')) as unknown as {
    appendDemoReply?: (input: DemoReplyInput) => unknown
  }
  module.appendDemoReply?.({
    rootRunId: ROOT_RUN_ID,
    agentId: demoAgentId(),
    agentName: 'Qgent',
    text,
  })
}

export const agentRunHandlers = [
  http.get('/api/projects/:projectId/agent-runs', ({ request }) => {
    const topicId = new URL(request.url).searchParams.get('topicId')
    if (topicId !== AGENT_RUN_DEMO.topicId) return HttpResponse.json({ data: [] })
    // 第一次拉演示群快照时开始播放；后续轮询看到的就是被推进的状态。
    if (!demo.started) {
      demo.started = true
      void playDemo(demo.generation)
    }
    return HttpResponse.json({ data: [snapshotOf(ROOT_RUN_ID), snapshotOf(CHILD_RUN_ID)] })
  }),
  // 字面量群 ID 只接管演示群，其它群的停止仍由聊天 mock 处理。
  http.post('/api/projects/:projectId/topics/901/messages/:messageId/cancel-agent', () =>
    HttpResponse.json({ data: { cancelledRuns: cancelDemo() } }),
  ),
  http.post('/api/projects/:projectId/topics/:topicId/agents/:agentId/cancel', ({ params }) => {
    const cancelledRuns =
      params.topicId === AGENT_RUN_DEMO.topicId && params.agentId === demoAgentId()
        ? cancelDemo()
        : 0
    return HttpResponse.json({ data: { cancelledRuns } })
  }),
]
