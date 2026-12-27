import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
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
  const view = render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return { ...view, router }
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
      if (url === '/api/v1/projects/p1/topics/t1/read' && init?.method === 'POST') {
        return jsonResponse({ data: { topicId: 't1', lastReadSequenceNo: 1, unreadCount: 0 } })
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
    const box = screen.getByPlaceholderText(/发消息/)
    await user.type(box, '@Qg')
    const listbox = await screen.findByRole('listbox', { name: '提及成员补全' })
    await user.click(within(listbox).getByRole('button', { name: /Qgent/ }))
    await user.type(box, '帮我查一下日志{enter}')

    expect(await screen.findByText('@Qgent 帮我查一下日志')).toBeInTheDocument()
  })

  it('guards IME composition Enter, supports Shift+Enter, reuses clientMessageId on retry, uploads attachments, and opens/sends a DM', async () => {
    const user = userEvent.setup()
    let failFirstTopicSend = true
    const topicClientIds: string[] = []
    let dmConversations: Array<{
      id: string
      projectId: string
      peer: { id: string; type: 'AGENT' | 'USER'; displayName: string; avatarUrl: null }
      unreadCount: number
    }> = []
    let nextSeq = 1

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
        return jsonResponse({ data: [], page: { nextCursor: null, hasMore: false } })
      }
      if (url === '/api/v1/projects/p1' && method === 'GET') {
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
      if (url.startsWith('/api/v1/projects/p1/topics?') && method === 'GET') {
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
      if (url.startsWith('/api/v1/projects/p1/direct-messages?') && method === 'GET') {
        return jsonResponse({ data: dmConversations, page: { nextCursor: null, hasMore: false } })
      }
      if (url === '/api/v1/projects/p1/direct-messages' && method === 'POST') {
        const created = {
          id: 'dm1',
          projectId: 'p1',
          peer: { id: 'a1', type: 'AGENT' as const, displayName: 'Qgent', avatarUrl: null },
          unreadCount: 0,
        }
        dmConversations = [created]
        return jsonResponse({ data: created })
      }
      if (url.startsWith('/api/v1/projects/p1/agents') && method === 'GET') {
        return jsonResponse({
          data: [
            { id: 'a1', name: 'Qgent', description: '', defaultAgent: true, status: 'ACTIVE' },
          ],
        })
      }
      if (url.startsWith('/api/v1/projects/p1/members') && method === 'GET') {
        return jsonResponse({
          data: [
            {
              userId: 'u1',
              displayName: 'Alice',
              email: 'alice@qgents.dev',
              role: 'PROJECT_ADMIN',
            },
          ],
          page: { nextCursor: null, hasMore: false },
        })
      }
      if (url === '/api/v1/projects/p1/topics/t1/members' && method === 'GET') {
        return jsonResponse({
          data: [
            { id: 'u1', displayName: 'Alice', memberType: 'USER', email: 'alice@qgents.dev' },
            { id: 'a1', displayName: 'Qgent', memberType: 'AGENT', description: '默认助手' },
          ],
        })
      }
      if (url === '/api/v1/projects/p1/topics/t1/read' && method === 'POST') {
        return jsonResponse({
          data: { topicId: 't1', lastReadSequenceNo: nextSeq, unreadCount: 0 },
        })
      }
      if (url === '/api/v1/projects/p1/direct-messages/dm1/read' && method === 'POST') {
        return jsonResponse({
          data: { conversationId: 'dm1', lastReadSequenceNo: nextSeq, unreadCount: 0 },
        })
      }
      if (url === '/api/v1/projects/p1/topics/t1/messages' && method === 'POST') {
        const body = JSON.parse(String(init?.body)) as {
          type: 'TEXT' | 'IMAGE' | 'FILE'
          content: Record<string, unknown>
          clientMessageId: string
        }
        if (body.type === 'TEXT') {
          topicClientIds.push(body.clientMessageId)
          if (failFirstTopicSend) {
            failFirstTopicSend = false
            return jsonResponse({ error: { code: 'TEMP', message: '网络波动' } }, 503)
          }
        }
        nextSeq += 1
        return jsonResponse({
          data: {
            id: `m-${nextSeq}`,
            topicId: 't1',
            sequence: nextSeq,
            type: body.type,
            content: body.content,
            senderId: 'u1',
            senderType: 'USER',
            senderName: 'Alice',
            clientMessageId: body.clientMessageId,
            createdAt: '2026-12-26T03:05:00Z',
          },
        })
      }
      if (url.startsWith('/api/v1/projects/p1/topics/t1/messages') && method === 'GET') {
        return jsonResponse({ data: [], page: { nextCursor: null, hasMore: false } })
      }
      if (url === '/api/v1/projects/p1/attachments' && method === 'POST') {
        return jsonResponse(
          {
            data: {
              attachmentId: 'att-1',
              uploadUrl: '/api/v1/projects/p1/attachments/att-1',
              method: 'PUT',
              headers: { 'Content-Type': 'text/plain' },
            },
          },
          201,
        )
      }
      if (url === '/api/v1/projects/p1/attachments/att-1' && method === 'PUT') {
        expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer atk')
        return new Response(null, { status: 204 })
      }
      if (url === '/api/v1/projects/p1/attachments/att-1/confirm' && method === 'POST') {
        return jsonResponse({ data: { attachmentId: 'att-1', status: 'READY' } })
      }
      if (url.startsWith('/api/v1/projects/p1/direct-messages/dm1/messages') && method === 'GET') {
        return jsonResponse({ data: [], page: { nextCursor: null, hasMore: false } })
      }
      if (url === '/api/v1/projects/p1/direct-messages/dm1/messages' && method === 'POST') {
        const body = JSON.parse(String(init?.body)) as { content: { text: string } }
        return jsonResponse({
          data: {
            id: 'dm-m1',
            topicId: 'dm1',
            sequence: 1,
            type: 'TEXT',
            content: body.content,
            senderId: 'u1',
            senderType: 'USER',
            senderName: 'Alice',
            createdAt: '2026-12-26T03:10:00Z',
          },
        })
      }
      if (url.startsWith('/api/v1/projects/p1/agent-runs?') && method === 'GET') {
        return jsonResponse({ data: [] })
      }
      if (url.startsWith('/api/v1/projects/p1/agent-plans?') && method === 'GET') {
        return jsonResponse({ data: [] })
      }
      throw new Error(`Unexpected request: ${method} ${url}`)
    })

    const { router } = renderChat('/projects/p1/chat?topicId=t1')
    const box = await screen.findByPlaceholderText(/发消息/)

    // 1. IME composition Enter must NOT send
    await user.type(box, '第一行')
    fireEvent.compositionStart(box)
    fireEvent.keyDown(box, { key: 'Enter', isComposing: true })
    fireEvent.compositionEnd(box)
    expect(topicClientIds).toHaveLength(0)

    // 2. Shift+Enter retains newline, then Enter attempts send (fails first, keeps draft + reuses clientMessageId on retry)
    await user.type(box, '{Shift>}{Enter}{/Shift}第二行{enter}')
    await waitFor(() => expect(topicClientIds).toHaveLength(1))
    expect(box).toHaveValue('第一行\n第二行')

    // Retry sends the exact same clientMessageId and clears draft on success
    await user.type(box, '{enter}')
    await waitFor(() => expect(topicClientIds).toHaveLength(2))
    expect(topicClientIds[0]).toBe(topicClientIds[1])
    expect(box).toHaveValue('')
    expect(await screen.findByText(/第一行/)).toBeInTheDocument()

    // 3. Upload a file attachment -> authenticates PUT and renders file card
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement
    const file = new File(['hello'], 'notes.txt', { type: 'text/plain' })
    fireEvent.change(fileInput, { target: { files: [file] } })
    expect(await screen.findByRole('button', { name: /notes\.txt/ })).toBeInTheDocument()

    // 4. Switch to DM tab, open a DM with Qgent, navigate to ?dm=dm1, and send message
    await user.click(screen.getByRole('tab', { name: /私聊/ }))
    await user.click(await screen.findByRole('button', { name: '发起私聊' }))
    await user.click(await screen.findByRole('button', { name: /Qgent/ }))

    await waitFor(() => {
      expect((router.state.location.search as { dm?: string }).dm).toBe('dm1')
    })
    const dmBox = await screen.findByPlaceholderText('发私聊消息…')
    await user.type(dmBox, '私聊测试{enter}')
    expect(await screen.findByText('私聊测试')).toBeInTheDocument()
  })
})
