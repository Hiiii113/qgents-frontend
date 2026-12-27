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
  const view = render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return { ...view, router, queryClient }
}

describe('Auth and Projects flow (No-Team baseline)', () => {
  const fetchMock = vi.fn<typeof fetch>()

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock)
    fetchMock.mockReset()
    clearSessionTokens()
    Element.prototype.scrollIntoView = vi.fn()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('logs in with plain HTTPS password and lands on top-level Projects page', async () => {
    const user = userEvent.setup()
    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input)
      const method = (init?.method ?? 'GET').toUpperCase()
      if (url === '/api/v1/auth/login' && method === 'POST') {
        return jsonResponse({
          data: {
            accessToken: 'atk',
            refreshToken: 'rtk',
            user: { id: 'u1', email: 'alice@qgents.dev', displayName: 'Alice', avatarUrl: null },
          },
        })
      }
      if (url === '/api/v1/me' && method === 'GET') {
        return jsonResponse({
          data: {
            user: { id: 'u1', email: 'alice@qgents.dev', displayName: 'Alice', avatarUrl: null },
            projects: [],
          },
        })
      }
      if (url.startsWith('/api/v1/projects?') && method === 'GET') {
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
      if (url === '/api/v1/notifications' && method === 'GET') {
        return jsonResponse({ data: [] })
      }
      throw new Error(`Unexpected request: ${method} ${url}`)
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

  it('creates a project directly without teamId, navigates to its workspace, and supports search & archived restore', async () => {
    const user = userEvent.setup()
    setSessionTokens({ accessToken: 'atk', refreshToken: 'rtk' })

    let projects = [
      {
        id: 'p-arch',
        name: '历史归档项目',
        description: '可随时恢复',
        role: 'PROJECT_ADMIN',
        status: 'ARCHIVED',
        memberCount: 2,
        avatarUrl: null,
      },
    ]

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input)
      const method = (init?.method ?? 'GET').toUpperCase()
      if (url === '/api/v1/me' && method === 'GET') {
        return jsonResponse({
          data: {
            user: { id: 'u1', email: 'alice@qgents.dev', displayName: 'Alice', avatarUrl: null },
            projects: [],
          },
        })
      }
      if (url === '/api/v1/notifications' && method === 'GET') return jsonResponse({ data: [] })
      if (url.startsWith('/api/v1/projects?') && method === 'GET') {
        return jsonResponse({ data: projects, page: { nextCursor: null, hasMore: false } })
      }
      if (url === '/api/v1/projects/p-arch/restore' && method === 'POST') {
        projects = projects.map((p) => (p.id === 'p-arch' ? { ...p, status: 'ACTIVE' } : p))
        return jsonResponse({ data: projects.find((p) => p.id === 'p-arch') })
      }
      if (url === '/api/v1/projects' && method === 'POST') {
        const body = JSON.parse(String(init?.body)) as { name: string }
        const created = {
          id: 'p99',
          name: body.name,
          description: '',
          role: 'PROJECT_ADMIN',
          status: 'ACTIVE',
          memberCount: 1,
          avatarUrl: null,
        }
        projects = [...projects, created]
        return jsonResponse({ data: created }, 201)
      }
      if (url === '/api/v1/projects/p99' && method === 'GET') {
        return jsonResponse({ data: projects.find((p) => p.id === 'p99') })
      }
      if (url.startsWith('/api/v1/projects/p99/topics?') && method === 'GET') {
        return jsonResponse({
          data: [
            {
              id: 't99',
              projectId: 'p99',
              title: '默认讨论',
              defaultTopic: true,
              pinned: false,
              memberCount: 1,
              unreadCount: 0,
              mentionedUnread: 0,
            },
          ],
          page: { nextCursor: null, hasMore: false },
        })
      }
      if (url.startsWith('/api/v1/projects/p99/direct-messages?') && method === 'GET') {
        return jsonResponse({ data: [], page: { nextCursor: null, hasMore: false } })
      }
      if (url === '/api/v1/projects/p99/topics/t99/members' && method === 'GET') {
        return jsonResponse({
          data: [{ id: 'u1', displayName: 'Alice', memberType: 'USER', email: 'alice@qgents.dev' }],
        })
      }
      if (url.startsWith('/api/v1/projects/p99/topics/t99/messages') && method === 'GET') {
        return jsonResponse({ data: [], page: { nextCursor: null, hasMore: false } })
      }
      if (url.startsWith('/api/v1/projects/p99/agent-runs?') && method === 'GET') {
        return jsonResponse({ data: [] })
      }
      if (url.startsWith('/api/v1/projects/p99/agent-plans?') && method === 'GET') {
        return jsonResponse({ data: [] })
      }
      throw new Error(`Unexpected request: ${method} ${url}`)
    })

    const { router } = renderAt('/projects')

    // 1. Restore archived project from Archived tab -> appears in Active tab
    await user.click(await screen.findByRole('tab', { name: /已归档/ }))
    expect(await screen.findByText('历史归档项目')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '恢复' }))
    await user.click(screen.getByRole('tab', { name: /进行中/ }))
    expect(await screen.findByText('历史归档项目')).toBeInTheDocument()

    // 2. Unmatched search shows dedicated search-miss state with clear button
    const searchInput = screen.getByPlaceholderText('搜索项目…')
    await user.type(searchInput, '不存在的项目名')
    expect(await screen.findByText('无匹配项目')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '清除搜索' }))
    expect(await screen.findByText('历史归档项目')).toBeInTheDocument()

    // 3. Create new project -> navigates into its chat workspace and loads default topic
    const [newButton] = screen.getAllByRole('button', { name: '新建项目' })
    expect(newButton).toBeDefined()
    if (newButton) await user.click(newButton)
    await user.type(await screen.findByLabelText('项目名称'), 'MCP 测试项目{enter}')

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/projects/p99/chat')
    })
    expect(await screen.findByRole('heading', { name: '默认讨论' })).toBeInTheDocument()
  })
})
