import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createAppRouter } from '@/app/router'
import { clearSessionTokens, setSessionTokens } from '@/shared/api/http'

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function createMatchMediaController(initialDark: boolean) {
  let matches = initialDark
  const listeners = new Set<(event: MediaQueryListEvent) => void>()

  const mql = {
    media: '(prefers-color-scheme: dark)',
    get matches() {
      return matches
    },
    onchange: null,
    addEventListener: (_: string, listener: (event: MediaQueryListEvent) => void) => {
      listeners.add(listener)
    },
    removeEventListener: (_: string, listener: (event: MediaQueryListEvent) => void) => {
      listeners.delete(listener)
    },
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => true,
  }

  return {
    matchMedia: vi.fn().mockImplementation(() => mql),
    setDark(next: boolean) {
      matches = next
      for (const listener of listeners) {
        listener({ matches: next } as MediaQueryListEvent)
      }
    },
  }
}

function renderApp(path: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const baseRouter = createAppRouter()
  const router = createRouter({
    routeTree: baseRouter.routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
}

describe('Theme controls through AppShell and ProfileSettingsPage', () => {
  const fetchMock = vi.fn<typeof fetch>()

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock)
    fetchMock.mockReset()
    localStorage.clear()
    document.documentElement.classList.remove('dark')
    document.documentElement.style.colorScheme = ''
    setSessionTokens({ accessToken: 'atk', refreshToken: 'rtk' })

    fetchMock.mockImplementation(async (input) => {
      const url = String(input)
      if (url === '/api/v1/me') {
        return jsonResponse({
          data: {
            user: { id: 'u1', email: 'alice@qgents.dev', displayName: 'Alice', avatarUrl: null },
            projects: [],
          },
        })
      }
      if (url === '/api/v1/notifications') return jsonResponse({ data: [] })
      if (url.startsWith('/api/v1/projects?')) {
        return jsonResponse({ data: [], page: { nextCursor: null, hasMore: false } })
      }
      throw new Error(`Unexpected request: ${url}`)
    })
  })

  afterEach(() => {
    clearSessionTokens()
    localStorage.clear()
    document.documentElement.classList.remove('dark')
    document.documentElement.style.colorScheme = ''
    vi.unstubAllGlobals()
  })

  it('toggles dark mode from the header, syncs with ProfileSettingsPage, and respects system changes only in system mode', async () => {
    const user = userEvent.setup()
    const mm = createMatchMediaController(false)
    vi.stubGlobal('matchMedia', mm.matchMedia)

    renderApp('/settings')

    // Starts in system mode (light)
    const toggleBtn = await screen.findByRole('button', { name: '切换黑夜模式' })
    expect(document.documentElement.classList.contains('dark')).toBe(false)

    // System preference switches to dark while in system mode -> root follows
    act(() => mm.setDark(true))
    await waitFor(() => {
      expect(document.documentElement.classList.contains('dark')).toBe(true)
      expect(document.documentElement.style.colorScheme).toBe('dark')
    })
    expect(screen.getByRole('button', { name: '切换浅色模式' })).toBeInTheDocument()

    // Explicit header toggle -> switches to light and persists
    await user.click(toggleBtn)
    await waitFor(() => {
      expect(document.documentElement.classList.contains('dark')).toBe(false)
      expect(document.documentElement.style.colorScheme).toBe('light')
      expect(localStorage.getItem('qgents.theme')).toBe('light')
    })

    // System preference change must NOT override explicit light choice
    act(() => mm.setDark(false))
    act(() => mm.setDark(true))
    expect(document.documentElement.classList.contains('dark')).toBe(false)

    // Selecting dark mode from ProfileSettingsPage applies dark class and updates header toggle label
    await user.click(screen.getByRole('button', { name: '黑夜' }))
    await waitFor(() => {
      expect(document.documentElement.classList.contains('dark')).toBe(true)
      expect(document.documentElement.style.colorScheme).toBe('dark')
      expect(localStorage.getItem('qgents.theme')).toBe('dark')
      expect(screen.getByRole('button', { name: '切换浅色模式' })).toBeInTheDocument()
    })

    // Switching back to system mode in user menu follows system dark -> light change
    await user.click(screen.getByRole('button', { name: '用户菜单' }))
    await user.click(await screen.findByRole('button', { name: '自动' }))
    expect(localStorage.getItem('qgents.theme')).toBe('system')
    act(() => mm.setDark(false))
    await waitFor(() => {
      expect(document.documentElement.classList.contains('dark')).toBe(false)
      expect(document.documentElement.style.colorScheme).toBe('light')
    })
  })
})
