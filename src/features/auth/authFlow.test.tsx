import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router'
import { render, screen, waitFor } from '@testing-library/react'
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

function renderAt(path: string) {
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

describe('Auth and Projects flow (No-Team baseline)', () => {
  const fetchMock = vi.fn<typeof fetch>()

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock)
    fetchMock.mockReset()
    clearSessionTokens()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('logs in with plain HTTPS password and lands on top-level Projects page', async () => {
    const user = userEvent.setup()
    fetchMock.mockImplementation(async (input) => {
      const url = String(input)
      if (url === '/api/v1/auth/login') {
        return jsonResponse({
          data: {
            accessToken: 'atk',
            refreshToken: 'rtk',
            user: { id: 'u1', email: 'alice@qgents.dev', displayName: 'Alice', avatarUrl: null },
          },
        })
      }
      if (url === '/api/v1/me') {
        return jsonResponse({
          data: {
            user: { id: 'u1', email: 'alice@qgents.dev', displayName: 'Alice', avatarUrl: null },
            projects: [],
          },
        })
      }
      if (url.startsWith('/api/v1/projects')) {
        return jsonResponse({
          data: [
            {
              id: 'p1',
              name: '核心工作台',
              description: '无 Team 层新项目',
              role: 'PROJECT_ADMIN',
              status: 'ACTIVE',
              memberCount: 3,
              avatarUrl: null,
            },
          ],
          page: { nextCursor: null, hasMore: false },
        })
      }
      if (url === '/api/v1/notifications') {
        return jsonResponse({ data: [] })
      }
      return jsonResponse({ data: {} })
    })

    renderAt('/login')
    await user.type(await screen.findByLabelText('工作邮箱'), 'alice@qgents.dev')
    await user.type(screen.getByLabelText('密码'), 'secret123')
    await user.click(screen.getByRole('button', { name: '登录' }))

    expect(await screen.findByText('核心工作台')).toBeInTheDocument()
    const loginCall = fetchMock.mock.calls.find(([u]) => String(u) === '/api/v1/auth/login')
    expect(JSON.parse(String(loginCall?.[1]?.body))).toEqual({
      email: 'alice@qgents.dev',
      password: 'secret123',
    })
  })

  it('creates a new project directly under /api/v1/projects without teamId', async () => {
    const user = userEvent.setup()
    setSessionTokens({ accessToken: 'atk', refreshToken: 'rtk' })

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input)
      if (url === '/api/v1/me') {
        return jsonResponse({
          data: {
            user: { id: 'u1', email: 'alice@qgents.dev', displayName: 'Alice', avatarUrl: null },
            projects: [],
          },
        })
      }
      if (url === '/api/v1/notifications') {
        return jsonResponse({ data: [] })
      }
      if (url === '/api/v1/projects' && init?.method === 'POST') {
        return jsonResponse(
          {
            data: {
              id: 'p99',
              name: 'MCP 测试项目',
              description: '直连项目',
              role: 'PROJECT_ADMIN',
              status: 'ACTIVE',
              memberCount: 1,
              avatarUrl: null,
            },
          },
          201,
        )
      }
      if (url.startsWith('/api/v1/projects')) {
        return jsonResponse({ data: [], page: { nextCursor: null, hasMore: false } })
      }
      return jsonResponse({ data: {} })
    })

    renderAt('/projects')
    const [newButton] = await screen.findAllByRole('button', { name: '新建项目' })
    expect(newButton).toBeDefined()
    if (newButton) await user.click(newButton)
    await user.type(await screen.findByLabelText('项目名称'), 'MCP 测试项目{enter}')

    await waitFor(() => {
      const postCall = fetchMock.mock.calls.find(
        ([u, init]) => String(u) === '/api/v1/projects' && init?.method === 'POST',
      )
      expect(postCall).toBeDefined()
    })
  })
})
