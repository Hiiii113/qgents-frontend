import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createAppRouter } from '@/app/router'
import { useAgentRunsStore } from '@/entities/runs'
import { clearSessionTokens, setSessionTokens } from '@/shared/api/http'

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function renderChat(path: string) {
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

describe('ChatWorkspacePage', () => {
  const fetchMock = vi.fn<typeof fetch>()

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock)
    fetchMock.mockReset()
    useAgentRunsStore.getState().clearAll()
    setSessionTokens({ accessToken: 'atk', refreshToken: 'rtk' })
    Element.prototype.scrollIntoView = vi.fn()
  })

  afterEach(() => {
    clearSessionTokens()
    vi.unstubAllGlobals()
  })

  it('loads topic messages, sends message with @Qgent mention, displays RunStopBar, and cancels active run', async () => {
    const user = userEvent.setup()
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
      if (url === '/api/v1/notifications') return jsonResponse({ data: [] })
      if (url.startsWith('/api/v1/projects?')) {
        return jsonResponse({
          data: [
            {
              id: 'p1',
              name: 'Qgents 核心',
              description: '',
              role: 'PROJECT_ADMIN',
              status: 'ACTIVE',
              memberCount: 2,
              avatarUrl: null,
            },
          ],
          page: { nextCursor: null, hasMore: false },
        })
      }
      if (url === '/api/v1/projects/p1') {
        return jsonResponse({
          data: {
            id: 'p1',
            name: 'Qgents 核心',
            description: '',
            role: 'PROJECT_ADMIN',
            status: 'ACTIVE',
            memberCount: 2,
            avatarUrl: null,
          },
        })
      }
      if (url.startsWith('/api/v1/projects/p1/topics?')) {
        return jsonResponse({
          data: [
            {
              id: 't1',
              projectId: 'p1',
              title: '默认讨论',
              defaultTopic: true,
              pinned: false,
              memberCount: 2,
              unreadCount: 0,
              mentionedUnread: 0,
            },
          ],
          page: { nextCursor: null, hasMore: false },
        })
      }
      if (url.startsWith('/api/v1/projects/p1/direct-messages?')) {
        return jsonResponse({ data: [], page: { nextCursor: null, hasMore: false } })
      }
      if (url === '/api/v1/projects/p1/topics/t1/members') {
        return jsonResponse({
          data: [
            { id: 'u1', displayName: 'Alice', memberType: 'USER', email: 'alice@qgents.dev' },
            { id: 'a1', displayName: 'Qgent', memberType: 'AGENT', description: '默认助手' },
          ],
        })
      }
      if (url.startsWith('/api/v1/projects/p1/topics/t1/messages') && init?.method === 'POST') {
        const body = JSON.parse(String(init.body)) as {
          content: { text: string }
          mentions?: { type: string; id: string }[]
        }
        return jsonResponse({
          data: {
            id: 'm2',
            topicId: 't1',
            sequence: 2,
            type: 'TEXT',
            content: body.content,
            senderId: 'u1',
            senderType: 'USER',
            senderName: 'Alice',
            mentions: body.mentions,
            createdAt: '2026-12-26T03:00:00Z',
          },
        })
      }
      if (url.startsWith('/api/v1/projects/p1/topics/t1/messages')) {
        return jsonResponse({
          data: [
            {
              id: 'm1',
              topicId: 't1',
              sequence: 1,
              type: 'TEXT',
              content: { text: '大家好，开始今天的需求评审' },
              senderId: 'u1',
              senderType: 'USER',
              senderName: 'Alice',
              createdAt: '2026-12-26T02:50:00Z',
            },
          ],
          page: { nextCursor: null, hasMore: false },
        })
      }
      if (url.startsWith('/api/v1/projects/p1/agent-runs?')) {
        return jsonResponse({
          data: [
            {
              runId: 'r1',
              projectId: 'p1',
              topicId: 't1',
              agentId: 'a1',
              agentName: 'Qgent',
              triggerMessageId: 'm1',
              canCancel: true,
              status: 'RUNNING',
              activity: '正在检索仓库 PR',
              rounds: 1,
              promptTokens: 1200,
              cachedTokens: 600,
              cacheHitRate: 0.5,
              revision: 1,
              steps: [],
              createdAt: '2026-12-26T02:51:00Z',
            },
          ],
        })
      }
      if (url.startsWith('/api/v1/projects/p1/agent-plans?')) {
        return jsonResponse({ data: [] })
      }
      if (url === '/api/v1/projects/p1/agent-runs/r1/cancel') {
        return jsonResponse({ data: { cancelledRuns: 1 } })
      }
      return jsonResponse({ data: {} })
    })

    renderChat('/projects/p1/chat?topicId=t1')

    expect(await screen.findByText('大家好，开始今天的需求评审')).toBeInTheDocument()
    expect((await screen.findAllByText('正在检索仓库 PR')).length).toBeGreaterThanOrEqual(1)

    // Stop active run via RunStopBar
    await user.click(screen.getByRole('button', { name: '停止 Qgent 的运行' }))
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([u]) => String(u) === '/api/v1/projects/p1/agent-runs/r1/cancel',
        ),
      ).toBe(true)
    })

    // Send a message mentioning @Qgent
    const box = screen.getByPlaceholderText(/输入消息/)
    await user.type(box, '@Qg')
    const listbox = await screen.findByRole('listbox', { name: '提及成员补全' })
    await user.click(within(listbox).getByRole('button', { name: /Qgent/ }))
    await user.type(box, '帮我查一下日志{enter}')

    expect(await screen.findByText('@Qgent 帮我查一下日志')).toBeInTheDocument()
  })
})
