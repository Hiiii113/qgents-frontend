import { http, HttpResponse } from 'msw'
import { projectAgents } from './agents'
import { MOCK_USER } from './state'
import {
  isTerminalStatus,
  type AgentPlan,
  type AgentRunStatus,
  type ExecutionStep,
  type PlanStep,
  type RunWorkspace,
} from '@/features/agent-runs'

/**
 * Mock 演示用的 Agent 运行与计划（Spec #61）：固定群 901（project '2'）。
 * 仅返回根运行快照，子 Agent 执行步骤聚合在 steps 中（fromSubagent=true）。
 */
export const AGENT_RUN_DEMO = {
  projectId: '2',
  topicId: '901',
  triggerMessageId: '9011',
} as const

const ROOT_RUN_ID = '9001'
const STEP_MS = 300

interface DemoState {
  started: boolean
  cancelled: boolean
  generation: number
  status: AgentRunStatus
  round: number
  revision: number
  activity: string | null
  planAdopted: boolean
  workspace: RunWorkspace | null
  steps: ExecutionStep[]
  planSteps: PlanStep[]
  planRevision: number
  planUpdatedAt: string | null
  result: string | null
  createdAt: string
  finishedAt: string | null
}

function createDemoState(): DemoState {
  return {
    started: false,
    cancelled: false,
    generation: 0,
    status: 'RUNNING',
    round: 1,
    revision: 1,
    activity: '正在工作',
    planAdopted: false,
    workspace: null,
    steps: [],
    planSteps: [],
    planRevision: 0,
    planUpdatedAt: null,
    result: null,
    createdAt: new Date().toISOString(),
    finishedAt: null,
  }
}

const demo: DemoState = createDemoState()

/** 仅 mock 测试使用：复位演示状态并让仍在跑的播放循环失效。 */
export function resetAgentRunDemo(): void {
  const nextGeneration = demo.generation + 1
  Object.assign(demo, createDemoState(), { generation: nextGeneration })
}

function demoAgent() {
  const agent = projectAgents(AGENT_RUN_DEMO.projectId).find((item) => item.defaultAgent)
  return {
    id: agent?.id ?? '',
    name: agent?.name ?? 'Qgent',
    avatarUrl: agent?.avatarUrl ?? null,
  }
}

function planResponseFor(projectId: string, topicId: string, agentId: string): AgentPlan {
  const agent = demoAgent()
  const isDemo =
    projectId === AGENT_RUN_DEMO.projectId &&
    topicId === AGENT_RUN_DEMO.topicId &&
    agentId === agent.id
  const steps = isDemo ? demo.planSteps : []
  return {
    projectId,
    topicId,
    agentId,
    agentName: isDemo ? agent.name : 'Agent',
    agentAvatarUrl: isDemo ? agent.avatarUrl : null,
    steps,
    completedCount: steps.filter((step) => step.status === 'COMPLETED').length,
    totalCount: steps.length,
    revision: isDemo ? demo.planRevision : 0,
    updatedAt: isDemo ? demo.planUpdatedAt : null,
  }
}

function snapshotOf() {
  const agent = demoAgent()
  const terminal = isTerminalStatus(demo.status)
  const completedCount = demo.planSteps.filter((step) => step.status === 'COMPLETED').length
  const currentStep = demo.planSteps.find((step) => step.status === 'IN_PROGRESS')?.content ?? null
  return {
    runId: ROOT_RUN_ID,
    parentRunId: null,
    rootRunId: ROOT_RUN_ID,
    projectId: AGENT_RUN_DEMO.projectId,
    topicId: AGENT_RUN_DEMO.topicId,
    agentId: agent.id,
    agentName: agent.name,
    agentAvatarUrl: agent.avatarUrl,
    triggerMessageId: AGENT_RUN_DEMO.triggerMessageId,
    createdBy: MOCK_USER.id,
    canCancel: true,
    status: demo.status,
    failureCode: null,
    round: demo.round,
    rounds: terminal ? demo.round : 0,
    promptTokens: 0,
    cachedTokens: 0,
    cacheHitRate: 0,
    revision: demo.revision,
    activity: terminal ? null : demo.activity,
    planAdopted: terminal ? false : demo.planAdopted,
    currentPlanStep: terminal || !demo.planAdopted ? null : currentStep,
    planCompletedCount: terminal || !demo.planAdopted ? 0 : completedCount,
    planTotalCount: terminal || !demo.planAdopted ? 0 : demo.planSteps.length,
    workspace: terminal ? null : demo.workspace,
    steps: terminal ? [] : demo.steps.map((step) => ({ ...step })),
    result: demo.result,
    createdAt: demo.createdAt,
    finishedAt: demo.finishedAt,
  }
}

function updatePlan(steps: PlanStep[]): void {
  demo.planSteps = steps
  demo.planRevision += 1
  demo.planUpdatedAt = new Date().toISOString()
  demo.planAdopted = steps.length > 0
  demo.revision += 1
}

function pushStep(
  stepId: string,
  summary: string,
  status: ExecutionStep['status'],
  fromSubagent = false,
): void {
  const now = new Date().toISOString()
  const existing = demo.steps.find((item) => item.stepId === stepId)
  if (existing) {
    existing.status = status
    existing.summary = summary
    if (status !== 'RUNNING') existing.finishedAt = now
  } else {
    demo.steps.push({
      stepId,
      sequence: demo.steps.length + 1,
      summary,
      status,
      fromSubagent,
      startedAt: now,
      finishedAt: status === 'RUNNING' ? null : now,
    })
  }
  demo.activity = status === 'RUNNING' ? summary : '正在工作'
  demo.revision += 1
}

function finishDemo(status: AgentRunStatus, result: string | null = null): void {
  demo.status = status
  demo.revision += 1
  demo.activity = null
  demo.finishedAt = new Date().toISOString()
  if (result) demo.result = result
}

const wait = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms)
  })

async function playDemo(generation: number): Promise<void> {
  const alive = () => generation === demo.generation && !demo.cancelled
  await wait(STEP_MS)
  if (!alive()) return

  demo.workspace = { workspaceId: 'w1', name: '默认工作区', isDefault: true }
  updatePlan([
    { content: '检查仓库结构与消息渲染', status: 'IN_PROGRESS' },
    { content: '验证虚拟列表定位', status: 'PENDING' },
  ])
  pushStep(`${ROOT_RUN_ID}:c1`, '查看聊天组件结构', 'RUNNING')
  await wait(STEP_MS)
  if (!alive()) return

  pushStep(`${ROOT_RUN_ID}:c1`, '查看聊天组件结构', 'SUCCEEDED')
  updatePlan([
    { content: '检查仓库结构与消息渲染', status: 'COMPLETED' },
    { content: '验证虚拟列表定位', status: 'IN_PROGRESS' },
  ])
  pushStep('9002:c2', '子 Agent 检查虚拟列表', 'RUNNING', true)
  await wait(STEP_MS)
  if (!alive()) return

  pushStep('9002:c2', '子 Agent 检查虚拟列表', 'SUCCEEDED', true)
  updatePlan([
    { content: '检查仓库结构与消息渲染', status: 'COMPLETED' },
    { content: '验证虚拟列表定位', status: 'COMPLETED' },
  ])
  finishDemo(
    'SUCCEEDED',
    '已完成：整条消息交付、输入框上方工作状态条与右侧计划面板已就绪。',
  )
  await wait(STEP_MS)
  if (!alive()) return
  await appendFinalMessage(
    '**已完成**：整条消息交付、输入框上方工作状态条与右侧计划面板已就绪。',
  )
}

function cancelDemo(): number {
  demo.cancelled = true
  if (demo.status !== 'RUNNING' && demo.status !== 'CANCELLING') return 0
  // 取消不自动完成或删除计划
  finishDemo('CANCELLED')
  return 1
}

interface DemoReplyInput {
  rootRunId: string
  agentId: string
  agentName: string
  text: string
}

async function appendFinalMessage(text: string): Promise<void> {
  const module = (await import('./projectChat')) as unknown as {
    appendDemoReply?: (input: DemoReplyInput) => unknown
  }
  const agent = demoAgent()
  module.appendDemoReply?.({
    rootRunId: ROOT_RUN_ID,
    agentId: agent.id,
    agentName: agent.name,
    text,
  })
}

export const agentRunHandlers = [
  http.get('/api/projects/:projectId/agent-runs', ({ request }) => {
    const url = new URL(request.url)
    const topicId = url.searchParams.get('topicId')
    const activeOnly = url.searchParams.get('activeOnly') === 'true'
    if (topicId !== AGENT_RUN_DEMO.topicId) return HttpResponse.json({ data: [] })
    if (!demo.started) {
      demo.started = true
      void playDemo(demo.generation)
    }
    const snap = snapshotOf()
    if (activeOnly && isTerminalStatus(snap.status)) {
      return HttpResponse.json({ data: [] })
    }
    return HttpResponse.json({ data: [snap] })
  }),
  http.post('/api/projects/:projectId/agent-runs/:runId/cancel', ({ params }) => {
    const cancelledRuns = params.runId === ROOT_RUN_ID ? cancelDemo() : 0
    return HttpResponse.json({ data: { cancelledRuns } })
  }),
  http.get('/api/projects/:projectId/agent-plans', ({ params, request }) => {
    const topicId = new URL(request.url).searchParams.get('topicId') ?? ''
    if (params.projectId !== AGENT_RUN_DEMO.projectId || topicId !== AGENT_RUN_DEMO.topicId) {
      return HttpResponse.json({ data: [] })
    }
    const plan = planResponseFor(String(params.projectId), topicId, demoAgent().id)
    return HttpResponse.json({ data: plan.steps.length ? [plan] : [] })
  }),
  http.get('/api/projects/:projectId/agent-plans/:agentId', ({ params, request }) => {
    const topicId = new URL(request.url).searchParams.get('topicId') ?? ''
    return HttpResponse.json({
      data: planResponseFor(String(params.projectId), topicId, String(params.agentId)),
    })
  }),
  http.post('/api/projects/:projectId/topics/901/messages/:messageId/cancel-agent', () =>
    HttpResponse.json({ data: { cancelledRuns: cancelDemo() } }),
  ),
  http.post('/api/projects/:projectId/topics/:topicId/agents/:agentId/cancel', ({ params }) => {
    const cancelledRuns =
      params.topicId === AGENT_RUN_DEMO.topicId && params.agentId === demoAgent().id
        ? cancelDemo()
        : 0
    return HttpResponse.json({ data: { cancelledRuns } })
  }),
]
