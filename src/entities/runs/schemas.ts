import { z } from 'zod'

export const executionStepSchema = z.object({
  stepId: z.string(),
  sequence: z.number(),
  summary: z.string(),
  status: z.enum(['RUNNING', 'SUCCEEDED', 'FAILED', 'CANCELLED', 'UNKNOWN']).catch('UNKNOWN'),
  fromSubagent: z.boolean().optional().default(false),
  startedAt: z.string().nullable().optional(),
  finishedAt: z.string().nullable().optional(),
})

export const runWorkspaceSchema = z.object({
  workspaceId: z.string(),
  name: z.string(),
})

export const agentRunSchema = z.object({
  runId: z.string(),
  parentRunId: z.string().nullable().optional(),
  rootRunId: z.string().nullable().optional(),
  projectId: z.string(),
  topicId: z.string(),
  agentId: z.string(),
  agentName: z.string().nullable().optional().default('Agent'),
  agentAvatarUrl: z.string().nullable().optional().default(null),
  triggerMessageId: z.string().nullable().optional(),
  createdBy: z.string().nullable().optional(),
  canCancel: z.boolean().optional(),
  status: z.enum(['RUNNING', 'CANCELLING', 'CANCELLED', 'SUCCEEDED', 'FAILED']).catch('RUNNING'),
  failureCode: z.string().nullable().optional(),
  round: z.number().optional().default(0),
  rounds: z.number().optional().default(0),
  promptTokens: z.number().optional().default(0),
  cachedTokens: z.number().optional().default(0),
  cacheHitRate: z.number().optional().default(0),
  revision: z.number().optional().default(0),
  activity: z.string().nullable().optional(),
  planAdopted: z.boolean().optional().default(false),
  currentPlanStep: z.string().nullable().optional(),
  planCompletedCount: z.number().optional().default(0),
  planTotalCount: z.number().optional().default(0),
  workspace: runWorkspaceSchema.nullable().optional(),
  steps: z.array(executionStepSchema).optional().default([]),
  result: z.string().nullable().optional(),
  createdAt: z.string().nullable().optional(),
  finishedAt: z.string().nullable().optional(),
})

export const planStepSchema = z.object({
  id: z.string().optional(),
  content: z.string().optional().default(''),
  status: z.enum(['PENDING', 'IN_PROGRESS', 'COMPLETED', 'SKIPPED', 'CANCELLED']).catch('PENDING'),
})

export const agentPlanSchema = z.object({
  projectId: z.string(),
  topicId: z.string(),
  agentId: z.string(),
  agentName: z.string().nullable().optional().default('Agent'),
  agentAvatarUrl: z.string().nullable().optional().default(null),
  steps: z.array(planStepSchema).optional().default([]),
  completedCount: z.number().optional().default(0),
  totalCount: z.number().optional().default(0),
  revision: z.number().optional().default(0),
  updatedAt: z.string().nullable().optional(),
})

export type ExecutionStep = z.infer<typeof executionStepSchema>
export type AgentRun = z.infer<typeof agentRunSchema>
export type PlanStep = z.infer<typeof planStepSchema>
export type AgentPlan = z.infer<typeof agentPlanSchema>

export function isRunActive(status: AgentRun['status']): boolean {
  return status === 'RUNNING' || status === 'CANCELLING'
}

export function canStopRun(
  run: Pick<AgentRun, 'canCancel' | 'createdBy'>,
  currentUserId?: string | null,
  isProjectAdmin?: boolean,
): boolean {
  if (typeof run.canCancel === 'boolean') return run.canCancel
  return Boolean((currentUserId && run.createdBy === currentUserId) || isProjectAdmin)
}

export function getRunSummary(run: AgentRun): string {
  if (run.status === 'CANCELLING') return run.activity || '正在停止…'
  if (run.planAdopted && run.currentPlanStep) return run.currentPlanStep
  const runningStep = [...run.steps].reverse().find((s) => s.status === 'RUNNING')
  if (runningStep?.summary) return runningStep.summary
  const lastStep = run.steps.at(-1)
  if (lastStep?.summary) return lastStep.summary
  return run.activity || '正在工作'
}
