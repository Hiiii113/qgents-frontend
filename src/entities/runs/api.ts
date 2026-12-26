import { z } from 'zod'
import { apiRequest, withQuery } from '@/shared/api/http'
import { agentPlanSchema, agentRunSchema } from './schemas'

const cancelResponseSchema = z.object({
  cancelledRuns: z.number().optional().default(0),
})

export const runsApi = {
  listRuns(
    projectId: string,
    topicId: string,
    options: { activeOnly?: boolean; limit?: number } = {},
    signal?: AbortSignal,
  ) {
    return apiRequest(
      withQuery(`/projects/${encodeURIComponent(projectId)}/agent-runs`, {
        topicId,
        activeOnly: options.activeOnly ?? false,
        limit: options.limit ?? 20,
      }),
      z.array(agentRunSchema),
      { signal },
    )
  },

  listPlans(projectId: string, topicId: string, signal?: AbortSignal) {
    return apiRequest(
      withQuery(`/projects/${encodeURIComponent(projectId)}/agent-plans`, { topicId }),
      z.array(agentPlanSchema),
      { signal },
    )
  },

  getPlan(projectId: string, topicId: string, agentId: string, signal?: AbortSignal) {
    return apiRequest(
      withQuery(
        `/projects/${encodeURIComponent(projectId)}/agent-plans/${encodeURIComponent(agentId)}`,
        { topicId },
      ),
      agentPlanSchema,
      { signal },
    )
  },

  cancelRun(projectId: string, runId: string) {
    return apiRequest(
      `/projects/${encodeURIComponent(projectId)}/agent-runs/${encodeURIComponent(runId)}/cancel`,
      cancelResponseSchema,
      { method: 'POST' },
    )
  },
}
