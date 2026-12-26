import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type AgentApplicationInput, agentApi } from './api'

export const agentKeys = {
  list: (projectId: string) => ['projects', projectId, 'agents'] as const,
}

export const projectAgentsQueryOptions = (projectId: string) =>
  queryOptions({
    queryKey: agentKeys.list(projectId),
    queryFn: ({ signal }) => agentApi.list(projectId, signal),
    enabled: Boolean(projectId),
  })

export function useProjectAgentsQuery(projectId: string) {
  return useQuery(projectAgentsQueryOptions(projectId))
}

export function useApplyAgentMutation(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: AgentApplicationInput) => agentApi.apply(projectId, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: agentKeys.list(projectId) })
    },
  })
}

export function useToggleAgentStatusMutation(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ agentId, enable }: { agentId: string; enable: boolean }) =>
      enable ? agentApi.enable(projectId, agentId) : agentApi.disable(projectId, agentId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: agentKeys.list(projectId) })
    },
  })
}
