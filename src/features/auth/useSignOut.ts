import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useCallback } from 'react'
import { useLogoutMutation } from '@/entities/auth'
import { useRunStreamStore } from '@/entities/runs'
import { clearSessionTokens, getSessionTokens } from '@/shared/api/http'
import { realtimeClient } from '@/shared/api/ws'

export function useSignOut() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const logoutMutation = useLogoutMutation()
  const { mutateAsync } = logoutMutation

  const signOut = useCallback(async () => {
    const tokens = getSessionTokens()
    try {
      if (tokens?.refreshToken) {
        await mutateAsync(tokens.refreshToken)
      }
    } catch {
      // Local sign-out still proceeds if the server session is already gone.
    } finally {
      clearSessionTokens()
      realtimeClient.disconnect()
      useRunStreamStore.getState().reset()
      await queryClient.cancelQueries()
      queryClient.clear()
      await navigate({ to: '/login', replace: true })
    }
  }, [mutateAsync, navigate, queryClient])

  return { signOut, isPending: logoutMutation.isPending }
}
