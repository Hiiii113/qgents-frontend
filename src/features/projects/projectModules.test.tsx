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

function renderPath(path: string) {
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

describe('Project modules (Memory & Direct Member Settings)', () => {
  const fetchMock = vi.fn<typeof fetch>()

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock)
    fetchMock.mockReset()
    setSessionTokens({ accessToken: 'atk', refreshToken: 'rtk' })
  })

  afterEach(() => {
    clearSessionTokens()
    vi.unstubAllGlobals()
  })

  it('switches between Project Memory and Topic Memory with markdown outline', async () => {
    const user = userEvent.setup()
    fetchMock.mockImplementation(async (input) => {
      const url = String(input)
      if (url === '/api/v1/me') {
        return jsonResponse({
          data: {
            user: { id: 'u1', email: 'a@q.dev', displayName: 'Alice', avatarUrl: null },
            projects: [],
          },
        })
      }
      if (url === '/api/v1/notifications') return jsonResponse({ data: [] })
      if (url.startsWith('/api/v1/projects?')) {
        return jsonResponse({ data: [], page: { nextCursor: null, hasMore: false } })
      }
      if (url.startsWith('/api/v1/projects/p1/topics?')) {
        return jsonResponse({
          data: [{ id: 't1', projectId: 'p1', title: '架构讨论', defaultTopic: true }],
          page: { nextCursor: null, hasMore: false },
        })
      }
      if (url === '/api/v1/projects/p1/memory') {
        return jsonResponse({
          data: {
            projectId: 'p1',
            content: '## 技术选型\n统一使用 React 19 与 Tailwind v4。',
            updatedAt: '2026-12-26T02:00:00Z',
          },
        })
      }
      if (url === '/api/v1/projects/p1/topics/t1/memory') {
        return jsonResponse({
          data: {
            projectId: 'p1',
            topicId: 't1',
            content: '## 结论\n移除 Team 层并由 Project 直接管理成员。',
            updatedAt: '2026-12-26T02:30:00Z',
          },
        })
      }
      return jsonResponse({ data: {} })
    })

    renderPath('/projects/p1/memory')
    expect(await screen.findByText(/统一使用 React 19/)).toBeInTheDocument()

    await user.click(await screen.findByRole('button', { name: '架构讨论' }))
    expect(await screen.findByText(/移除 Team 层并由 Project 直接管理成员/)).toBeInTheDocument()
  })

  it('adds project members directly by email in ProjectSettingsPage', async () => {
    const user = userEvent.setup()
    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input)
      if (url === '/api/v1/me') {
        return jsonResponse({
          data: {
            user: { id: 'u1', email: 'admin@q.dev', displayName: 'Admin', avatarUrl: null },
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
            description: '无 Team',
            role: 'PROJECT_ADMIN',
            status: 'ACTIVE',
            memberCount: 1,
            avatarUrl: null,
          },
        })
      }
      if (url === '/api/v1/projects/p1/members' && init?.method === 'POST') {
        return jsonResponse(
          {
            data: {
              userId: 'u2',
              displayName: 'Bob',
              email: 'bob@q.dev',
              avatarUrl: null,
              role: 'PROJECT_MEMBER',
            },
          },
          201,
        )
      }
      if (url.startsWith('/api/v1/projects/p1/members')) {
        return jsonResponse({
          data: [
            {
              userId: 'u1',
              displayName: 'Admin',
              email: 'admin@q.dev',
              avatarUrl: null,
              role: 'PROJECT_ADMIN',
            },
          ],
          page: { nextCursor: null, hasMore: false },
        })
      }
      return jsonResponse({ data: {} })
    })

    renderPath('/projects/p1/settings')
    await user.type(await screen.findByPlaceholderText('输入成员注册邮箱…'), 'bob@q.dev')
    await user.click(screen.getByRole('button', { name: '添加成员' }))

    await waitFor(() => {
      const postCall = fetchMock.mock.calls.find(
        ([u, init]) => String(u) === '/api/v1/projects/p1/members' && init?.method === 'POST',
      )
      expect(postCall).toBeDefined()
      expect(JSON.parse(String(postCall?.[1]?.body))).toEqual({
        email: 'bob@q.dev',
        role: 'PROJECT_MEMBER',
      })
    })
  })
})
