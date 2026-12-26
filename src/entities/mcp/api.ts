import { z } from 'zod'
import { apiRequest, apiRequestVoid } from '@/shared/api/http'
import {
  type McpAuthMode,
  mcpConnectionSchema,
  mcpOAuthUrlSchema,
  mcpTestResultSchema,
} from './schemas'

export const mcpApi = {
  list(projectId: string, signal?: AbortSignal) {
    return apiRequest(
      `/projects/${encodeURIComponent(projectId)}/mcp`,
      z.array(mcpConnectionSchema),
      { signal },
    )
  },

  create(projectId: string, input: { name: string; url: string; authMode: McpAuthMode }) {
    return apiRequest(`/projects/${encodeURIComponent(projectId)}/mcp`, mcpConnectionSchema, {
      method: 'POST',
      body: input,
    })
  },

  update(projectId: string, id: string, input: { name: string; enabled: boolean }) {
    return apiRequestVoid(
      `/projects/${encodeURIComponent(projectId)}/mcp/${encodeURIComponent(id)}`,
      { method: 'PUT', body: input },
    )
  },

  remove(projectId: string, id: string) {
    return apiRequestVoid(
      `/projects/${encodeURIComponent(projectId)}/mcp/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    )
  },

  saveBearer(projectId: string, id: string, token: string) {
    return apiRequestVoid(
      `/projects/${encodeURIComponent(projectId)}/mcp/${encodeURIComponent(id)}/credential`,
      { method: 'PUT', body: { token } },
    )
  },

  disconnectCredential(projectId: string, id: string) {
    return apiRequestVoid(
      `/projects/${encodeURIComponent(projectId)}/mcp/${encodeURIComponent(id)}/credential`,
      { method: 'DELETE' },
    )
  },

  assignAgents(projectId: string, id: string, agentIds: string[]) {
    return apiRequestVoid(
      `/projects/${encodeURIComponent(projectId)}/mcp/${encodeURIComponent(id)}/agents`,
      {
        method: 'PUT',
        body: {
          agentIds: agentIds.map((value) => (/^\d+$/.test(value) ? Number(value) : value)),
        },
      },
    )
  },

  beginOAuth(projectId: string, id: string) {
    return apiRequest(
      `/projects/${encodeURIComponent(projectId)}/mcp/${encodeURIComponent(id)}/oauth`,
      mcpOAuthUrlSchema,
      { method: 'POST' },
    )
  },

  completeOAuth(projectId: string, input: { state: string; code?: string | null }) {
    return apiRequestVoid(`/projects/${encodeURIComponent(projectId)}/mcp/oauth/complete`, {
      method: 'POST',
      body: input,
    })
  },

  testConnection(projectId: string, id: string) {
    return apiRequest(
      `/projects/${encodeURIComponent(projectId)}/mcp/${encodeURIComponent(id)}/test`,
      mcpTestResultSchema,
      { method: 'POST' },
    )
  },
}
