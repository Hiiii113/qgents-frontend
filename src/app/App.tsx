import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { useRunStreamStore } from '@/entities/runs'
import { setOnSessionExpired } from '@/shared/api/http'
import { realtimeClient } from '@/shared/api/ws'
import { ToastViewport } from '@/shared/ui'
import { createAppRouter } from './router'

function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        refetchOnWindowFocus: false,
        staleTime: 30_000,
      },
      mutations: {
        retry: false,
      },
    },
  })
}

export function App() {
  const [queryClient] = useState(createQueryClient)
  const [router] = useState(createAppRouter)

  useEffect(() => {
    setOnSessionExpired(() => {
      void (async () => {
        try {
          realtimeClient.disconnect()
          useRunStreamStore.getState().reset()
          await queryClient.cancelQueries()
          queryClient.clear()
          if (router.state.location.pathname !== '/login') {
            await router.navigate({ to: '/login', replace: true })
          }
        } catch {
          // Session-expiry cleanup failures must not surface as unhandled rejections.
        }
      })()
    })
    return () => {
      setOnSessionExpired(null)
    }
  }, [queryClient, router])

  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <ToastViewport />
    </QueryClientProvider>
  )
}
