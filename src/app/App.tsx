import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { setOnSessionExpired } from '@/shared/api/http'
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
      if (router.state.location.pathname !== '/login') {
        void router.navigate({ to: '/login', replace: true })
      }
    })
    return () => {
      setOnSessionExpired(null)
    }
  }, [router])

  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <ToastViewport />
    </QueryClientProvider>
  )
}
