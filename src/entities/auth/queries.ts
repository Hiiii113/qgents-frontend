import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  getSessionEpoch,
  getSessionTokens,
  type SessionTokens,
  setSessionTokens,
} from '@/shared/api/http'
import { authApi } from './api'
import type { SessionResponse, User } from './schemas'

export const authKeys = {
  me: ['auth', 'me'] as const,
}

export interface LoginInput {
  email: string
  password: string
}

export interface RegisterInput {
  email: string
  password: string
  displayName: string
}

function storeSession(session: SessionResponse): void {
  setSessionTokens({
    accessToken: session.access_token,
    refreshToken: session.refresh_token,
  })
}

export function useMeQuery() {
  return useQuery<User>({
    queryKey: authKeys.me,
    queryFn: ({ signal }) => authApi.me(signal),
    enabled: getSessionTokens() !== null,
    retry: false,
    staleTime: 30_000,
  })
}

export function useLoginMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: LoginInput) => authApi.login(input.email, input.password),
    onSuccess: (session) => {
      storeSession(session)
      queryClient.setQueryData<User>(authKeys.me, session.user)
    },
  })
}

export function useRegisterMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: RegisterInput) =>
      authApi.register(input.email, input.password, input.displayName),
    onSuccess: (session) => {
      storeSession(session)
      queryClient.setQueryData<User>(authKeys.me, session.user)
    },
  })
}

interface UpdateMeContext {
  epoch: number
  tokens: SessionTokens | null
}

export function useUpdateMeMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (displayName: string) => authApi.updateMe(displayName),
    onMutate: (): UpdateMeContext => ({
      epoch: getSessionEpoch(),
      tokens: getSessionTokens(),
    }),
    onSuccess: (user, _displayName, context) => {
      if (!context) return
      const currentTokens = getSessionTokens()
      const sameSession =
        context.epoch === getSessionEpoch() &&
        context.tokens !== null &&
        currentTokens !== null &&
        context.tokens.accessToken === currentTokens.accessToken &&
        context.tokens.refreshToken === currentTokens.refreshToken
      if (sameSession) {
        queryClient.setQueryData<User>(authKeys.me, user)
      }
    },
  })
}

export function useLogoutMutation() {
  return useMutation({
    mutationFn: (refreshToken: string) => authApi.logout(refreshToken),
  })
}
