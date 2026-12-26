import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { mcpApi } from './api'
import type { McpAuthMode } from './schemas'

export const mcpKeys = {
  list: (projectId: string) => ['projects', projectId, 'mcp'] as const,
}

export const mcpListQueryOptions = (projectId: string) =>
  queryOptions({
    queryKey: mcpKeys.list(projectId),
    queryFn: ({ signal }) => mcpApi.list(projectId, signal),
    enabled: Boolean(projectId),
  })

export function useMcpConnectionsQuery(projectId: string) {
  return useQuery(mcpListQueryOptions(projectId))
}

export function useCreateMcpMutation(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { name: string; url: string; authMode: McpAuthMode }) =>
      mcpApi.create(projectId, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: mcpKeys.list(projectId) })
    },
  })
}

export function useUpdateMcpMutation(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, name, enabled }: { id: string; name: string; enabled: boolean }) =>
      mcpApi.update(projectId, id, { name, enabled }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: mcpKeys.list(projectId) })
    },
  })
}

export function useDeleteMcpMutation(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => mcpApi.remove(projectId, id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: mcpKeys.list(projectId) })
    },
  })
}

export function useSaveMcpBearerMutation(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, token }: { id: string; token: string }) =>
      mcpApi.saveBearer(projectId, id, token),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: mcpKeys.list(projectId) })
    },
  })
}

export function useDisconnectMcpCredentialMutation(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => mcpApi.disconnectCredential(projectId, id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: mcpKeys.list(projectId) })
    },
  })
}

export function useAssignMcpAgentsMutation(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, agentIds }: { id: string; agentIds: string[] }) =>
      mcpApi.assignAgents(projectId, id, agentIds),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: mcpKeys.list(projectId) })
    },
  })
}

export function useTestMcpConnectionMutation(projectId: string) {
  return useMutation({
    mutationFn: (id: string) => mcpApi.testConnection(projectId, id),
  })
}
