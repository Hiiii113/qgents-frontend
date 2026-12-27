import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createAppRouter } from '@/app/router'
import { projectKeys } from '@/entities/project'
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
  const view = render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return { ...view, queryClient }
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
      throw new Error(`Unexpected request: ${url}`)
    })

    renderPath('/projects/p1/memory')
    expect(await screen.findByText(/统一使用 React 19/)).toBeInTheDocument()

    await user.click(await screen.findByRole('button', { name: '架构讨论' }))
    expect(await screen.findByText(/移除 Team 层并由 Project 直接管理成员/)).toBeInTheDocument()
  })

  it('adds project members directly and preserves unsaved project drafts across server refreshes', async () => {
    const user = userEvent.setup()
    let projectState = {
      id: 'p1',
      name: '核心项目',
      description: '无 Team',
      role: 'PROJECT_ADMIN',
      status: 'ACTIVE',
      memberCount: 1,
      avatarUrl: null,
    }
    let members = [
      {
        userId: 'u1',
        displayName: 'Admin',
        email: 'admin@q.dev',
        avatarUrl: null,
        role: 'PROJECT_ADMIN',
      },
    ]

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input)
      const method = (init?.method ?? 'GET').toUpperCase()
      if (url === '/api/v1/me' && method === 'GET') {
        return jsonResponse({
          data: {
            user: { id: 'u1', email: 'admin@q.dev', displayName: 'Admin', avatarUrl: null },
            projects: [],
          },
        })
      }
      if (url === '/api/v1/notifications' && method === 'GET') return jsonResponse({ data: [] })
      if (url.startsWith('/api/v1/projects?') && method === 'GET') {
        return jsonResponse({ data: [projectState], page: { nextCursor: null, hasMore: false } })
      }
      if (url === '/api/v1/projects/p1' && method === 'GET') {
        return jsonResponse({ data: projectState })
      }
      if (url === '/api/v1/projects/p1/members' && method === 'POST') {
        const body = JSON.parse(String(init?.body)) as { email: string; role: string }
        const added = {
          userId: 'u2',
          displayName: 'Bob',
          email: body.email,
          avatarUrl: null,
          role: body.role,
        }
        members = [...members, added]
        projectState = { ...projectState, memberCount: members.length }
        return jsonResponse({ data: added }, 201)
      }
      if (url.startsWith('/api/v1/projects/p1/members') && method === 'GET') {
        return jsonResponse({ data: members, page: { nextCursor: null, hasMore: false } })
      }
      throw new Error(`Unexpected request: ${method} ${url}`)
    })

    const { queryClient } = renderPath('/projects/p1/settings')

    // 1. Type an unsaved draft into project name, then trigger a server refresh with different server name
    const nameInput = await screen.findByLabelText('项目名称')
    await user.clear(nameInput)
    await user.type(nameInput, '本地未保存草稿')

    projectState = { ...projectState, name: '远端并发更新的名称' }
    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: projectKeys.detail('p1') })
    })
    await waitFor(() => {
      expect(screen.getByText('远端并发更新的名称')).toBeInTheDocument()
    })
    expect(nameInput).toHaveValue('本地未保存草稿')

    // 2. Add Bob and verify Bob visibly renders in the member list
    await user.type(screen.getByPlaceholderText('输入成员邮箱…'), 'bob@q.dev')
    await user.click(screen.getByRole('button', { name: '添加' }))

    expect(await screen.findByText('Bob')).toBeInTheDocument()
    expect(screen.getByText('bob@q.dev')).toBeInTheDocument()
    const postCall = fetchMock.mock.calls.find(
      ([u, init]) => String(u) === '/api/v1/projects/p1/members' && init?.method === 'POST',
    )
    expect(JSON.parse(String(postCall?.[1]?.body))).toEqual({
      email: 'bob@q.dev',
      role: 'PROJECT_MEMBER',
    })
  })
})
