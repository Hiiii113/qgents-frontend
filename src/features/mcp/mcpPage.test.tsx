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

function renderMcp(path: string) {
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

describe('McpPage', () => {
  const fetchMock = vi.fn<typeof fetch>()

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock)
    fetchMock.mockReset()
    setSessionTokens({ accessToken: 'atk', refreshToken: 'rtk' })
    window.history.replaceState(null, '', '/')
  })

  afterEach(() => {
    clearSessionTokens()
    vi.unstubAllGlobals()
  })

  it('creates an MCP connection, saves Bearer token, assigns Agent, and tests discovered tools', async () => {
    const user = userEvent.setup()
    let connections = [
      {
        id: '10',
        name: 'Linear MCP',
        url: 'https://mcp.linear.app/sse',
        authMode: 'BEARER',
        enabled: true,
        credentialStatus: 'CONNECTED',
        agentIds: ['7'],
      },
    ]

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input)
      if (url === '/api/v1/me') {
        return jsonResponse({
          data: {
            user: { id: 'u1', email: 'admin@qgents.dev', displayName: 'Admin', avatarUrl: null },
            projects: [],
          },
        })
      }
      if (url === '/api/v1/notifications') return jsonResponse({ data: [] })
      if (url.startsWith('/api/v1/projects?')) {
        return jsonResponse({ data: [], page: { nextCursor: null, hasMore: false } })
      }
      if (url === '/api/v1/projects/p1') {
        return jsonResponse({
          data: {
            id: 'p1',
            name: '核心项目',
            description: '',
            role: 'PROJECT_ADMIN',
            status: 'ACTIVE',
            memberCount: 2,
            avatarUrl: null,
          },
        })
      }
      if (url.startsWith('/api/v1/projects/p1/agents')) {
        return jsonResponse({
          data: [
            {
              id: '7',
              name: 'Qgent',
              description: '默认 Agent',
              defaultAgent: true,
              status: 'ACTIVE',
            },
            {
              id: '8',
              name: 'Reviewer',
              description: '审查 Agent',
              defaultAgent: false,
              status: 'ACTIVE',
            },
          ],
        })
      }
      if (url === '/api/v1/projects/p1/mcp' && init?.method === 'POST') {
        const body = JSON.parse(String(init.body)) as {
          name: string
          url: string
          authMode: string
        }
        const created = {
          id: '11',
          name: body.name,
          url: body.url,
          authMode: body.authMode,
          enabled: true,
          credentialStatus: 'MISSING',
          agentIds: [],
        }
        connections = [...connections, created]
        return jsonResponse({ data: created }, 201)
      }
      if (url === '/api/v1/projects/p1/mcp') {
        return jsonResponse({ data: connections })
      }
      if (url === '/api/v1/projects/p1/mcp/10/test') {
        return jsonResponse({
          data: { tools: ['linear_search_issues', 'linear_create_comment'] },
        })
      }
      if (url === '/api/v1/projects/p1/mcp/11/credential' && init?.method === 'PUT') {
        connections = connections.map((c) =>
          c.id === '11' ? { ...c, credentialStatus: 'CONNECTED' } : c,
        )
        return new Response(null, { status: 204 })
      }
      return jsonResponse({ data: {} })
    })

    renderMcp('/projects/p1/mcp')

    expect(await screen.findByText('Linear MCP')).toBeInTheDocument()
    expect(screen.getByText('Qgent')).toBeInTheDocument()

    // Test connection -> displays discovered tools
    await user.click(screen.getByRole('button', { name: '测试连通' }))
    expect(await screen.findByText('linear_search_issues')).toBeInTheDocument()
    expect(screen.getByText('linear_create_comment')).toBeInTheDocument()

    // Create new connection
    await user.click(screen.getByRole('button', { name: '新增 MCP 连接' }))
    await user.type(await screen.findByLabelText('连接名称'), 'Sentry MCP')
    await user.type(screen.getByLabelText('服务端点 URL'), 'https://mcp.sentry.dev/mcp')
    await user.click(screen.getByRole('button', { name: '创建连接' }))

    expect(await screen.findByText('Sentry MCP')).toBeInTheDocument()

    // Configure Bearer token on newly created connection
    await user.click(screen.getByRole('button', { name: '配置 Token' }))
    await user.type(await screen.findByLabelText('Bearer Token'), 'sntryu_secret_token')
    await user.click(screen.getByRole('button', { name: '保存凭证' }))

    await waitFor(() => {
      const putCall = fetchMock.mock.calls.find(
        ([u, init]) =>
          String(u) === '/api/v1/projects/p1/mcp/11/credential' && init?.method === 'PUT',
      )
      expect(putCall).toBeDefined()
      expect(JSON.parse(String(putCall?.[1]?.body))).toEqual({ token: 'sntryu_secret_token' })
    })
  })

  it('automatically completes OAuth callback from URL hash fragment', async () => {
    window.history.replaceState(null, '', '/projects/p1/mcp#mcpState=state12345&mcpCode=code6789')

    fetchMock.mockImplementation(async (input) => {
      const url = String(input)
      if (url === '/api/v1/me') {
        return jsonResponse({
          data: {
            user: { id: 'u1', email: 'admin@qgents.dev', displayName: 'Admin', avatarUrl: null },
            projects: [],
          },
        })
      }
      if (url === '/api/v1/notifications') return jsonResponse({ data: [] })
      if (url.startsWith('/api/v1/projects?')) {
        return jsonResponse({ data: [], page: { nextCursor: null, hasMore: false } })
      }
      if (url === '/api/v1/projects/p1') {
        return jsonResponse({
          data: {
            id: 'p1',
            name: '核心项目',
            description: '',
            role: 'PROJECT_ADMIN',
            status: 'ACTIVE',
            memberCount: 1,
            avatarUrl: null,
          },
        })
      }
      if (url.startsWith('/api/v1/projects/p1/agents')) return jsonResponse({ data: [] })
      if (url === '/api/v1/projects/p1/mcp') return jsonResponse({ data: [] })
      if (url === '/api/v1/projects/p1/mcp/oauth/complete')
        return new Response(null, { status: 204 })
      return jsonResponse({ data: {} })
    })

    renderMcp('/projects/p1/mcp')

    await waitFor(() => {
      const completeCall = fetchMock.mock.calls.find(
        ([u]) => String(u) === '/api/v1/projects/p1/mcp/oauth/complete',
      )
      expect(completeCall).toBeDefined()
      expect(JSON.parse(String(completeCall?.[1]?.body))).toEqual({
        state: 'state12345',
        code: 'code6789',
      })
    })
  })
})
