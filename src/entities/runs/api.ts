import { apiRequest } from '@/shared/api/http'
import {
  type RunConversationType,
  type RunView,
  runsResponseSchema,
  runViewSchema,
} from './schemas'

function projectPath(projectId: string): string {
  return `/api/v1/projects/${encodeURIComponent(projectId)}`
}

function conversationRunsPath(
  projectId: string,
  conversationType: RunConversationType,
  conversationId: string,
): string {
  return `${projectPath(projectId)}/conversations/${conversationType}/${encodeURIComponent(conversationId)}/runs`
}

function runPath(projectId: string, runId: string): string {
  return `${projectPath(projectId)}/runs/${encodeURIComponent(runId)}`
}

export async function listConversationRuns(
  projectId: string,
  conversationType: RunConversationType,
  conversationId: string,
  signal?: AbortSignal,
): Promise<RunView[]> {
  const payload = await apiRequest<unknown>(
    conversationRunsPath(projectId, conversationType, conversationId),
    { signal },
  )
  return runsResponseSchema.parse(payload).runs
}

export async function getRun(
  projectId: string,
  runId: string,
  signal?: AbortSignal,
): Promise<RunView> {
  const payload = await apiRequest<unknown>(runPath(projectId, runId), { signal })
  return runViewSchema.parse(payload)
}

export async function cancelRun(projectId: string, runId: string): Promise<RunView> {
  const payload = await apiRequest<unknown>(`${runPath(projectId, runId)}/cancel`, {
    method: 'POST',
  })
  return runViewSchema.parse(payload)
}

export const runsApi = {
  listConversationRuns,
  getRun,
  cancelRun,
}
