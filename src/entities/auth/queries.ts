import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { clearSessionTokens, getSessionTokens } from '@/shared/api/http'
import { realtimeClient } from '@/shared/api/ws'
import { authApi } from './api'

export const authKeys = {
  me: ['auth', 'me'] as const,
}

export const meQueryOptions = () =>
  queryOptions({
    queryKey: authKeys.me,
    queryFn: ({ signal }) => authApi.me(signal),
    staleTime: 30_000,
  })

export function useMeQuery() {
  return useQuery({
    ...meQueryOptions(),
    enabled: getSessionTokens() !== null,
  })
}

export function useUpdateMeMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { displayName?: string; avatarUrl?: string | null }) =>
      authApi.updateMe(input),
    onSuccess: (updatedUser) => {
      queryClient.setQueryData(
        authKeys.me,
        (prev: { user: unknown; projects: unknown[] } | undefined) =>
          prev ? { ...prev, user: updatedUser } : prev,
      )
      void queryClient.invalidateQueries({ queryKey: authKeys.me })
    },
  })
}

export function useSignOut() {
  const queryClient = useQueryClient()

  return async () => {
    const tokens = getSessionTokens()
    clearSessionTokens()
    realtimeClient.disconnect()
    queryClient.clear()
    if (tokens?.refreshToken) {
      await authApi.logout(tokens.refreshToken).catch(() => {})
    }
  }
}
