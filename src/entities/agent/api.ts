import { z } from 'zod'
import { apiRequest, withQuery } from '@/shared/api/http'
import { agentSchema } from './schemas'

export interface AgentApplicationInput {
  name: string
  description?: string
  systemPrompt: string
}

export const agentApi = {
  list(projectId: string, options?: { includeDisabled?: boolean }, signal?: AbortSignal) {
    return apiRequest(
      withQuery(`/projects/${encodeURIComponent(projectId)}/agents`, {
        includeDisabled: options?.includeDisabled ? true : undefined,
      }),
      z.array(agentSchema),
      { signal },
    )
  },

  apply(projectId: string, input: AgentApplicationInput) {
    return apiRequest(
      `/projects/${encodeURIComponent(projectId)}/agents/applications`,
      agentSchema,
      {
        method: 'POST',
        body: input,
      },
    )
  },

  enable(projectId: string, agentId: string) {
    return apiRequest(
      `/projects/${encodeURIComponent(projectId)}/agents/${encodeURIComponent(agentId)}/enable`,
      agentSchema,
      { method: 'POST' },
    )
  },

  disable(projectId: string, agentId: string) {
    return apiRequest(
      `/projects/${encodeURIComponent(projectId)}/agents/${encodeURIComponent(agentId)}/disable`,
      agentSchema,
      { method: 'POST' },
    )
  },
}
