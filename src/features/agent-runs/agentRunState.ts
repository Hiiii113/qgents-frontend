import {
  isTerminalStatus,
  isTerminalStepStatus,
  type AgentPlan,
  type AgentRun,
  type AgentRunStatus,
  type ExecutionStep,
  type ExecutionStepStatus,
  type PlanStep,
  type PlanStepStatus,
  type RunWorkspace,
} from './types'

export type AgentRunSnapshot = AgentRun

export type AgentRunStreamEvent =
  | { kind: 'run.updated'; run: AgentRun }
  | { kind: 'plan.updated'; plan: AgentPlan }

export interface AgentRunsState {
  runs: Record<string, AgentRun>
  /** 按 agentId 存当前会话内各 Agent 的最新计划（整份替换，无历史版本）。 */
  plans: Record<string, AgentPlan>
}

export type AgentRunsAction =
  | { type: 'stream'; event: AgentRunStreamEvent }
  | {
      type: 'snapshots'
      snapshots: AgentRunSnapshot[]
      /** activeOnly 快照：在请求发起前已存在但未出现在结果中的活跃运行，视为已结束。 */
      activeOnly?: boolean
      knownRunIds?: string[]
    }
  | {
      type: 'plans'
      plans: AgentPlan[]
      /** 拉取会话全部非空计划时，请求前存在但结果缺失的 Agent 计划可能已被清空。 */
      knownAgentIds?: string[]
    }
  | { type: 'plan'; plan: AgentPlan }
  | { type: 'reset' }

const EMPTY_STATE: AgentRunsState = {
  runs: {},
  plans: {},
}

export function initialAgentRunsState(): AgentRunsState {
  return EMPTY_STATE
}

const RUN_STATUSES: readonly AgentRunStatus[] = [
  'RUNNING',
  'CANCELLING',
  'CANCELLED',
  'SUCCEEDED',
  'FAILED',
]

const STEP_STATUSES: readonly ExecutionStepStatus[] = [
  'RUNNING',
  'SUCCEEDED',
  'FAILED',
  'CANCELLED',
  'UNKNOWN',
]

const PLAN_STEP_STATUSES: readonly PlanStepStatus[] = ['PENDING', 'IN_PROGRESS', 'COMPLETED']

type Json = Record<string, unknown>

function asRecord(value: unknown): Json | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Json)
    : null
}

function requiredText(record: Json, key: string): string | null {
  const value = record[key]
  return typeof value === 'string' && value ? value : null
}

function optionalText(record: Json, key: string): string | null {
  const value = record[key]
  return typeof value === 'string' && value ? value : null
}

function readInteger(record: Json, key: string): number | null {
  const value = record[key]
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null
}

function readNumberOrZero(record: Json, key: string): number {
  const value = record[key]
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

function readRunStatus(record: Json): AgentRunStatus | null {
  const value = record.status
  return RUN_STATUSES.find((item) => item === value) ?? null
}

function readStepStatus(record: Json): ExecutionStepStatus | null {
  const value = record.status
  return STEP_STATUSES.find((item) => item === value) ?? null
}

function readPlanStepStatus(record: Json): PlanStepStatus | null {
  const value = record.status
  return PLAN_STEP_STATUSES.find((item) => item === value) ?? null
}

function readWorkspace(value: unknown): RunWorkspace | null {
  const record = asRecord(value)
  if (!record) return null
  const workspaceId = requiredText(record, 'workspaceId')
  const name = requiredText(record, 'name')
  if (!workspaceId || !name) return null
  return {
    workspaceId,
    name,
    isDefault: record.isDefault === true,
  }
}

function readExecutionSteps(value: unknown): ExecutionStep[] {
  if (!Array.isArray(value)) return []
  const steps: ExecutionStep[] = []
  for (const item of value) {
    const record = asRecord(item)
    if (!record) continue
    const stepId = requiredText(record, 'stepId')
    const sequence = readInteger(record, 'sequence')
    const summary = requiredText(record, 'summary')
    const status = readStepStatus(record)
    const startedAt = requiredText(record, 'startedAt')
    if (!stepId || sequence === null || !summary || !status || !startedAt) continue
    steps.push({
      stepId,
      sequence,
      summary,
      status,
      fromSubagent: record.fromSubagent === true,
      startedAt,
      finishedAt: optionalText(record, 'finishedAt'),
    })
  }
  return steps.sort((left, right) => left.sequence - right.sequence)
}

function readPlanSteps(value: unknown): PlanStep[] {
  if (!Array.isArray(value)) return []
  const steps: PlanStep[] = []
  for (const item of value) {
    const record = asRecord(item)
    if (!record) continue
    const content = requiredText(record, 'content')
    const status = readPlanStepStatus(record)
    if (!content || !status) continue
    steps.push({ content, status })
  }
  return steps
}

function readRun(value: unknown): AgentRun | null {
  const record = asRecord(value)
  if (!record) return null
  // 只接受根运行（parentRunId == null）；子 Agent 不单独占工作条。
  if (record.parentRunId !== null && record.parentRunId !== undefined) return null
  const runId = requiredText(record, 'runId')
  const rootRunId = requiredText(record, 'rootRunId')
  const projectId = requiredText(record, 'projectId')
  const topicId = requiredText(record, 'topicId')
  const agentId = requiredText(record, 'agentId')
  const status = readRunStatus(record)
  const revision = readInteger(record, 'revision')
  const createdAt = requiredText(record, 'createdAt')
  if (!runId || !rootRunId || !projectId || !topicId || !agentId || !status || revision === null || !createdAt)
    return null

  const terminal = isTerminalStatus(status)
  const planAdopted = !terminal && record.planAdopted === true
  const canCancel = typeof record.canCancel === 'boolean' ? record.canCancel : undefined

  return {
    runId,
    parentRunId: null,
    rootRunId,
    projectId,
    topicId,
    agentId,
    agentName: optionalText(record, 'agentName') ?? 'Agent',
    agentAvatarUrl: optionalText(record, 'agentAvatarUrl'),
    triggerMessageId: optionalText(record, 'triggerMessageId'),
    createdBy: optionalText(record, 'createdBy') ?? '',
    canCancel,
    status,
    failureCode: optionalText(record, 'failureCode'),
    round: readInteger(record, 'round') ?? 0,
    rounds: readInteger(record, 'rounds') ?? 0,
    promptTokens: readNumberOrZero(record, 'promptTokens'),
    cachedTokens: readNumberOrZero(record, 'cachedTokens'),
    cacheHitRate: readNumberOrZero(record, 'cacheHitRate'),
    revision,
    activity: terminal ? null : optionalText(record, 'activity'),
    planAdopted,
    currentPlanStep: planAdopted ? optionalText(record, 'currentPlanStep') : null,
    planCompletedCount: planAdopted ? (readInteger(record, 'planCompletedCount') ?? 0) : 0,
    planTotalCount: planAdopted ? (readInteger(record, 'planTotalCount') ?? 0) : 0,
    workspace: terminal ? null : readWorkspace(record.workspace),
    steps: terminal ? [] : readExecutionSteps(record.steps),
    result: optionalText(record, 'result'),
    createdAt,
    finishedAt: optionalText(record, 'finishedAt'),
  }
}

function readPlan(value: unknown): AgentPlan | null {
  const record = asRecord(value)
  if (!record) return null
  const projectId = requiredText(record, 'projectId')
  const topicId = requiredText(record, 'topicId')
  const agentId = requiredText(record, 'agentId')
  const revision = readInteger(record, 'revision')
  if (!projectId || !topicId || !agentId || revision === null) return null
  const steps = readPlanSteps(record.steps)
  const completedCount =
    readInteger(record, 'completedCount') ?? steps.filter((step) => step.status === 'COMPLETED').length
  const totalCount = readInteger(record, 'totalCount') ?? steps.length
  return {
    projectId,
    topicId,
    agentId,
    agentName: optionalText(record, 'agentName') ?? 'Agent',
    agentAvatarUrl: optionalText(record, 'agentAvatarUrl'),
    steps,
    completedCount,
    totalCount,
    revision,
    updatedAt: optionalText(record, 'updatedAt'),
  }
}

/** REST 运行快照入口：整体形状不对抛错，个别坏条目跳过。 */
export function parseAgentRunSnapshots(value: unknown): AgentRunSnapshot[] {
  if (!Array.isArray(value)) throw new Error('Agent 运行快照格式不正确')
  return value.map(readRun).filter((item): item is AgentRunSnapshot => item !== null)
}

/** REST 会话计划列表入口。 */
export function parseAgentPlans(value: unknown): AgentPlan[] {
  if (!Array.isArray(value)) throw new Error('Agent 计划列表格式不正确')
  return value.map(readPlan).filter((item): item is AgentPlan => item !== null)
}

/** REST 单个 Agent 计划入口。 */
export function parseAgentPlan(value: unknown): AgentPlan {
  const plan = readPlan(value)
  if (!plan) throw new Error('Agent 计划格式不正确')
  return plan
}

/**
 * WS 帧入口：只处理 agent-run.updated 与 agent-plan.updated。
 * 已移除的 agent-run.delta 与其它未知帧一律忽略。
 */
export function parseAgentRunFrame(type: string, payload: unknown): AgentRunStreamEvent | null {
  if (type === 'agent-run.updated') {
    const run = readRun(payload)
    return run ? { kind: 'run.updated', run } : null
  }
  if (type === 'agent-plan.updated') {
    const plan = readPlan(payload)
    return plan ? { kind: 'plan.updated', plan } : null
  }
  return null
}

/** 合并执行步骤：按 stepId 去重，已结束步骤不得被迟到事件回退回 RUNNING。 */
function mergeSteps(existing: ExecutionStep[], incoming: ExecutionStep[]): ExecutionStep[] {
  const merged = new Map<string, ExecutionStep>()
  for (const step of existing) merged.set(step.stepId, step)
  for (const step of incoming) {
    const prev = merged.get(step.stepId)
    if (!prev) {
      merged.set(step.stepId, step)
      continue
    }
    if (isTerminalStepStatus(prev.status) && step.status === 'RUNNING') {
      continue
    }
    merged.set(step.stepId, {
      ...prev,
      ...step,
      finishedAt: step.finishedAt ?? prev.finishedAt,
    })
  }
  return [...merged.values()].sort(
    (left, right) => left.sequence - right.sequence || left.stepId.localeCompare(right.stepId),
  )
}

function applyRun(state: AgentRunsState, incoming: AgentRun): AgentRunsState {
  const existing = state.runs[incoming.runId]
  if (!existing) {
    return { ...state, runs: { ...state.runs, [incoming.runId]: incoming } }
  }
  // 已终态运行不得被迟到事件回退为 RUNNING / CANCELLING。
  if (isTerminalStatus(existing.status) && !isTerminalStatus(incoming.status)) {
    return state
  }
  const acceptingTerminal = !isTerminalStatus(existing.status) && isTerminalStatus(incoming.status)
  if (!acceptingTerminal && incoming.revision < existing.revision) {
    return state
  }
  if (!acceptingTerminal && incoming.revision === existing.revision) {
    // 相同版本仅在 REST 补全 canCancel 时更新，避免重复事件抖动。
    if (incoming.canCancel !== undefined && existing.canCancel === undefined) {
      return {
        ...state,
        runs: { ...state.runs, [incoming.runId]: { ...existing, canCancel: incoming.canCancel } },
      }
    }
    return state
  }

  const terminal = isTerminalStatus(incoming.status)
  const next: AgentRun = {
    ...incoming,
    canCancel: incoming.canCancel ?? existing.canCancel,
    revision: Math.max(existing.revision, incoming.revision),
    activity: terminal ? null : incoming.activity,
    workspace: terminal ? null : incoming.workspace,
    steps: terminal ? [] : mergeSteps(existing.steps, incoming.steps),
    planAdopted: terminal ? false : incoming.planAdopted,
    currentPlanStep: terminal ? null : incoming.currentPlanStep,
    planCompletedCount: terminal ? 0 : incoming.planCompletedCount,
    planTotalCount: terminal ? 0 : incoming.planTotalCount,
  }
  return { ...state, runs: { ...state.runs, [incoming.runId]: next } }
}

function applySnapshots(
  state: AgentRunsState,
  snapshots: AgentRunSnapshot[],
  activeOnly?: boolean,
  knownRunIds?: string[],
): AgentRunsState {
  let next = snapshots.reduce(applyRun, state)
  if (!activeOnly) return next

  const activeIds = new Set(snapshots.map((item) => item.runId))
  const candidates = knownRunIds ? new Set(knownRunIds) : null
  let changed = false
  const runs = { ...next.runs }
  for (const run of Object.values(runs)) {
    if (isTerminalStatus(run.status)) continue
    if (activeIds.has(run.runId)) continue
    if (candidates && !candidates.has(run.runId)) continue
    changed = true
    runs[run.runId] = {
      ...run,
      status: 'SUCCEEDED',
      activity: null,
      workspace: null,
      steps: [],
      planAdopted: false,
      currentPlanStep: null,
      planCompletedCount: 0,
      planTotalCount: 0,
    }
  }
  return changed ? { ...next, runs } : next
}

function applyPlan(state: AgentRunsState, incoming: AgentPlan): AgentRunsState {
  const existing = state.plans[incoming.agentId]
  if (existing && existing.revision > 0 && incoming.revision < existing.revision) {
    return state
  }
  return {
    ...state,
    plans: {
      ...state.plans,
      [incoming.agentId]: incoming,
    },
  }
}

function applyPlans(
  state: AgentRunsState,
  plans: AgentPlan[],
  knownAgentIds?: string[],
): AgentRunsState {
  let next = plans.reduce(applyPlan, state)
  if (!knownAgentIds?.length) return next
  const present = new Set(plans.map((plan) => plan.agentId))
  let changed = false
  const updatedPlans = { ...next.plans }
  for (const agentId of knownAgentIds) {
    if (present.has(agentId)) continue
    const existing = updatedPlans[agentId]
    if (!existing || existing.steps.length === 0) continue
    changed = true
    updatedPlans[agentId] = {
      ...existing,
      steps: [],
      completedCount: 0,
      totalCount: 0,
    }
  }
  return changed ? { ...next, plans: updatedPlans } : next
}

export function agentRunsReducer(state: AgentRunsState, action: AgentRunsAction): AgentRunsState {
  switch (action.type) {
    case 'stream':
      return action.event.kind === 'run.updated'
        ? applyRun(state, action.event.run)
        : applyPlan(state, action.event.plan)
    case 'snapshots':
      return applySnapshots(state, action.snapshots, action.activeOnly, action.knownRunIds)
    case 'plans':
      return applyPlans(state, action.plans, action.knownAgentIds)
    case 'plan':
      return applyPlan(state, action.plan)
    case 'reset':
      return EMPTY_STATE
  }
}

function compareRunOrder(left: AgentRun, right: AgentRun): number {
  const a = Number(left.runId)
  const b = Number(right.runId)
  return Number.isFinite(a) && Number.isFinite(b) ? a - b : left.runId.localeCompare(right.runId)
}

/** 所有已知根运行，按 runId 升序稳定输出。 */
export function listAgentRuns(state: AgentRunsState): AgentRun[] {
  return Object.values(state.runs).sort(compareRunOrder)
}

/** 仅返回仍在工作中的根运行（RUNNING / CANCELLING），供工作状态条和成员状态展示。 */
export function listActiveRuns(state: AgentRunsState): AgentRun[] {
  return listAgentRuns(state).filter((run) => !isTerminalStatus(run.status))
}
