import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getSessionEpoch } from '@/shared/api/http'
import { runsApi } from './api'
import { useRunStreamStore } from './runStreamStore'
import type { RunConversationType, RunView } from './schemas'

export const runsKeys = {
  all: ['runs'] as const,
  conversation: (
    projectId: string,
    conversationType: RunConversationType,
    conversationId: string,
  ) => ['runs', 'conversation', projectId, conversationType, conversationId] as const,
  run: (projectId: string, runId: string) => ['runs', 'run', projectId, runId] as const,
}

export function useConversationRunsQuery(
  projectId: string,
  conversationType: RunConversationType,
  conversationId: string,
  enabled = true,
) {
  return useQuery<RunView[]>({
    queryKey: runsKeys.conversation(projectId, conversationType, conversationId),
    queryFn: ({ signal }) =>
      runsApi.listConversationRuns(projectId, conversationType, conversationId, signal),
    enabled: Boolean(projectId) && Boolean(conversationId) && enabled,
    retry: false,
    staleTime: 30_000,
  })
}

export function useRunQuery(projectId: string, runId: string, enabled = true) {
  return useQuery<RunView>({
    queryKey: runsKeys.run(projectId, runId),
    queryFn: ({ signal }) => runsApi.getRun(projectId, runId, signal),
    enabled: Boolean(projectId) && Boolean(runId) && enabled,
    retry: false,
    staleTime: 30_000,
  })
}

interface CancelRunContext {
  initiatingEpoch: number
}

export function useCancelRunMutation(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (runId: string) => runsApi.cancelRun(projectId, runId),
    onMutate: (): CancelRunContext => ({
      initiatingEpoch: getSessionEpoch(),
    }),
    onSuccess: (view, _runId, context) => {
      if (!context || getSessionEpoch() !== context.initiatingEpoch) return
      useRunStreamStore.getState().markRunTerminal(view)
      const queryKey = runsKeys.conversation(
        projectId,
        view.conversation_type,
        view.conversation_id,
      )
      queryClient.setQueryData<RunView[]>(queryKey, (current) => {
        if (!current) return [view]
        if (current.some((run) => run.id === view.id)) {
          return current.map((run) => (run.id === view.id ? view : run))
        }
        return [view, ...current]
      })
    },
  })
}
