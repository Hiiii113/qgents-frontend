import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type AgentApplicationInput, agentApi } from './api'

export const agentKeys = {
  prefix: (projectId: string) => ['projects', projectId, 'agents'] as const,
  list: (projectId: string, includeDisabled = false) =>
    ['projects', projectId, 'agents', includeDisabled ? 'all' : 'active'] as const,
}

export const projectAgentsQueryOptions = (
  projectId: string,
  options?: { includeDisabled?: boolean },
) => {
  const includeDisabled = Boolean(options?.includeDisabled)
  return queryOptions({
    queryKey: agentKeys.list(projectId, includeDisabled),
    queryFn: ({ signal }) => agentApi.list(projectId, { includeDisabled }, signal),
    enabled: Boolean(projectId),
  })
}

export function useProjectAgentsQuery(projectId: string, options?: { includeDisabled?: boolean }) {
  return useQuery(projectAgentsQueryOptions(projectId, options))
}

export function useApplyAgentMutation(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: AgentApplicationInput) => agentApi.apply(projectId, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: agentKeys.prefix(projectId) })
    },
  })
}

export function useToggleAgentStatusMutation(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ agentId, enable }: { agentId: string; enable: boolean }) =>
      enable ? agentApi.enable(projectId, agentId) : agentApi.disable(projectId, agentId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: agentKeys.prefix(projectId) })
    },
  })
}
