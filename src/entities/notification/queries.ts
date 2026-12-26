import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { notificationApi } from './api'

export const notificationKeys = {
  all: ['notifications'] as const,
}

export const notificationsQueryOptions = () =>
  queryOptions({
    queryKey: notificationKeys.all,
    queryFn: ({ signal }) => notificationApi.list(signal),
    staleTime: 15_000,
  })

export function useNotificationsQuery() {
  return useQuery(notificationsQueryOptions())
}

export function useMarkNotificationReadMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => notificationApi.markRead(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: notificationKeys.all })
    },
  })
}

export function useMarkAllNotificationsReadMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => notificationApi.markAllRead(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: notificationKeys.all })
    },
  })
}
