import { request } from '@/api/client'
import {
  parseAgentPlan,
  parseAgentPlans,
  parseAgentRunSnapshots,
  type AgentRunSnapshot,
} from './agentRunState'
import type { AgentPlan } from './types'

/** 查询会话内活跃根运行快照（Topic 与私聊共用 topicId）。 */
export async function fetchAgentRunSnapshots(
  projectId: string,
  topicId: string,
  signal?: AbortSignal,
): Promise<AgentRunSnapshot[]> {
  const payload = await request<unknown>(
    `/projects/${encodeURIComponent(projectId)}/agent-runs?topicId=${encodeURIComponent(topicId)}&activeOnly=true`,
    { signal },
  )
  return parseAgentRunSnapshots(payload)
}

/** 停止指定根运行（可见性与停止权限在服务端独立校验）。 */
export async function cancelAgentRun(
  projectId: string,
  runId: string,
): Promise<{ cancelledRuns: number }> {
  return request<{ cancelledRuns: number }>(
    `/projects/${encodeURIComponent(projectId)}/agent-runs/${encodeURIComponent(runId)}/cancel`,
    { method: 'POST' },
  )
}

/** 查询会话内所有有非空计划的 Agent 当前计划。 */
export async function fetchAgentPlans(
  projectId: string,
  topicId: string,
  signal?: AbortSignal,
): Promise<AgentPlan[]> {
  const payload = await request<unknown>(
    `/projects/${encodeURIComponent(projectId)}/agent-plans?topicId=${encodeURIComponent(topicId)}`,
    { signal },
  )
  return parseAgentPlans(payload)
}

/** 查询单个 Agent 在当前会话的计划（未创建或已清空返回空 steps）。 */
export async function fetchAgentPlan(
  projectId: string,
  topicId: string,
  agentId: string,
  signal?: AbortSignal,
): Promise<AgentPlan> {
  const payload = await request<unknown>(
    `/projects/${encodeURIComponent(projectId)}/agent-plans/${encodeURIComponent(agentId)}?topicId=${encodeURIComponent(topicId)}`,
    { signal },
  )
  return parseAgentPlan(payload)
}
