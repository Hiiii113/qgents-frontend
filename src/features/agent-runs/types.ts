/** Spec #61：会话级 Agent 根运行状态、执行步骤与当前计划（Topic 与私聊共用）。 */

export type AgentRunStatus = 'RUNNING' | 'CANCELLING' | 'CANCELLED' | 'SUCCEEDED' | 'FAILED'

export type ExecutionStepStatus = 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'CANCELLED' | 'UNKNOWN'

export type PlanStepStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED'

const TERMINAL_RUN_STATUSES: readonly AgentRunStatus[] = ['SUCCEEDED', 'FAILED', 'CANCELLED']
const TERMINAL_STEP_STATUSES: readonly ExecutionStepStatus[] = [
  'SUCCEEDED',
  'FAILED',
  'CANCELLED',
  'UNKNOWN',
]

export function isTerminalStatus(status: AgentRunStatus): boolean {
  return TERMINAL_RUN_STATUSES.includes(status)
}

export function isTerminalStepStatus(status: ExecutionStepStatus): boolean {
  return TERMINAL_STEP_STATUSES.includes(status)
}

export interface RunWorkspace {
  workspaceId: string
  name: string
  isDefault: boolean
}

export interface ExecutionStep {
  stepId: string
  sequence: number
  summary: string
  status: ExecutionStepStatus
  fromSubagent: boolean
  startedAt: string
  finishedAt: string | null
}

export interface PlanStep {
  content: string
  status: PlanStepStatus
}

export interface AgentPlan {
  projectId: string
  topicId: string
  agentId: string
  agentName: string
  agentAvatarUrl: string | null
  steps: PlanStep[]
  completedCount: number
  totalCount: number
  revision: number
  updatedAt: string | null
}

/** 会话内单条根运行的最新状态；子 Agent 步骤已由后端聚合进 steps。 */
export interface AgentRun {
  runId: string
  parentRunId: null
  rootRunId: string
  projectId: string
  topicId: string
  agentId: string
  agentName: string
  agentAvatarUrl: string | null
  triggerMessageId: string | null
  createdBy: string
  /** REST 快照按当前用户返回；WS 广播缺省时由前端结合 createdBy / 项目管理员角色判定。 */
  canCancel?: boolean
  status: AgentRunStatus
  failureCode: string | null
  round: number
  rounds: number
  promptTokens: number
  cachedTokens: number
  cacheHitRate: number
  revision: number
  /** 实际活动文案：CANCELLING -> 正在停止…；RUNNING -> 最近执行中步骤摘要或"正在工作"；终态为 null。 */
  activity: string | null
  planAdopted: boolean
  currentPlanStep: string | null
  planCompletedCount: number
  planTotalCount: number
  workspace: RunWorkspace | null
  steps: ExecutionStep[]
  result: string | null
  createdAt: string
  finishedAt: string | null
}

export type AgentRunConnectionStatus =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'error'

export function replyClientMessageId(rootRunId: string): string {
  return `qgent-reply:${rootRunId}`
}

/** 最终回复消息标识；开始概述消息不带此前缀，因此不会提前结束根运行。 */
export function rootRunIdFromReply(clientMessageId: string | null | undefined): string | null {
  if (typeof clientMessageId !== 'string') return null
  return clientMessageId.startsWith('qgent-reply:') ? clientMessageId.slice(12) : null
}
