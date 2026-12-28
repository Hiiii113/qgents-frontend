import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAgentRunsStore } from '@/entities/runs'
import { clearSessionTokens, setSessionTokens } from '@/shared/api/http'
import { jsonResponse, renderAppAt } from '@/test/renderApp'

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
              content: { text: '大家好，开始今天的需求评审\n\n```ts\nconst ready = true\n```' },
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

    renderAppAt('/projects/p1/chat?topicId=t1')

    expect(await screen.findByText('大家好，开始今天的需求评审')).toBeInTheDocument()
    expect(screen.getByText('const ready = true').closest('pre')).toBeInTheDocument()
    expect((await screen.findAllByText('正在检索仓库 PR')).length).toBeGreaterThanOrEqual(1)
    expect(screen.getByRole('button', { name: /Qgent.*运行中/ })).toBeInTheDocument()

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

    const { router } = renderAppAt('/projects/p1/chat?topicId=t1')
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

  it('keeps inline Topic create and rename editors open with draft intact when mutations fail', async () => {
    const user = userEvent.setup()
    let failCreateOnce = true
    let failRenameOnce = true
    let topics = [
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
    ]

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input)
      const method = (init?.method ?? 'GET').toUpperCase()
      if (url === '/api/v1/me' && method === 'GET') {
        return jsonResponse({
          data: {
            user: { id: 'u1', email: 'alice@q.dev', displayName: 'Alice', avatarUrl: null },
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
            name: '核心项目',
            description: '',
            role: 'PROJECT_ADMIN',
            status: 'ACTIVE',
            memberCount: 2,
            avatarUrl: null,
          },
        })
      }
      if (url.startsWith('/api/v1/projects/p1/topics?') && method === 'GET') {
        return jsonResponse({ data: topics, page: { nextCursor: null, hasMore: false } })
      }
      if (url === '/api/v1/projects/p1/topics' && method === 'POST') {
        if (failCreateOnce) {
          failCreateOnce = false
          return jsonResponse({ error: { code: 'ERR', message: '创建失败' } }, 500)
        }
        const body = JSON.parse(String(init?.body)) as { title: string }
        const created = {
          id: 't2',
          projectId: 'p1',
          title: body.title,
          defaultTopic: false,
          pinned: false,
          memberCount: 1,
          unreadCount: 0,
          mentionedUnread: 0,
        }
        topics = [...topics, created]
        return jsonResponse({ data: created }, 201)
      }
      if (url === '/api/v1/projects/p1/topics/t2' && method === 'PATCH') {
        if (failRenameOnce) {
          failRenameOnce = false
          return jsonResponse({ error: { code: 'ERR', message: '重命名失败' } }, 500)
        }
        const body = JSON.parse(String(init?.body)) as { title: string }
        topics = topics.map((t) => (t.id === 't2' ? { ...t, title: body.title } : t))
        return jsonResponse({ data: topics.find((t) => t.id === 't2') })
      }
      if (url.startsWith('/api/v1/projects/p1/direct-messages?') && method === 'GET') {
        return jsonResponse({ data: [], page: { nextCursor: null, hasMore: false } })
      }
      if (url.endsWith('/members') && method === 'GET') return jsonResponse({ data: [] })
      if (url.includes('/messages') && method === 'GET') {
        return jsonResponse({ data: [], page: { nextCursor: null, hasMore: false } })
      }
      if (url.startsWith('/api/v1/projects/p1/agent-runs?') && method === 'GET') {
        return jsonResponse({ data: [] })
      }
      if (url.startsWith('/api/v1/projects/p1/agent-plans?') && method === 'GET') {
        return jsonResponse({ data: [] })
      }
      throw new Error(`Unexpected request: ${method} ${url}`)
    })

    renderAppAt('/projects/p1/chat?topicId=t1')

    // 1. Inline topic create fails once -> keeps editor open & draft intact -> retry succeeds
    await user.click(await screen.findByRole('button', { name: '新建话题' }))
    const createInput = await screen.findByLabelText('新话题名称')
    await user.type(createInput, '发布复盘{enter}')
    await waitFor(() => {
      expect(screen.getByLabelText('新话题名称')).toHaveValue('发布复盘')
    })
    await user.type(createInput, '{enter}')
    expect(await screen.findByRole('heading', { name: '发布复盘' })).toBeInTheDocument()

    // 2. Inline topic rename fails once -> keeps input open & draft intact -> retry succeeds
    await user.click(screen.getByRole('button', { name: '重命名' }))
    const renameInput = await screen.findByLabelText('话题名称')
    await user.clear(renameInput)
    await user.type(renameInput, 'Q4 发布复盘')
    await user.click(screen.getByRole('button', { name: '保存' }))
    await waitFor(() => {
      expect(screen.getByLabelText('话题名称')).toHaveValue('Q4 发布复盘')
    })
    await user.click(screen.getByRole('button', { name: '保存' }))
    expect(await screen.findByRole('heading', { name: 'Q4 发布复盘' })).toBeInTheDocument()
  })

  it('defaults to the most recently active DM when switching to the direct tab', async () => {
    const user = userEvent.setup()

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input)
      const method = (init?.method ?? 'GET').toUpperCase()
      if (url === '/api/v1/me' && method === 'GET') {
        return jsonResponse({
          data: {
            user: { id: 'u1', email: 'alice@q.dev', displayName: 'Alice', avatarUrl: null },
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
            name: '核心项目',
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
        return jsonResponse({
          data: [
            {
              id: 'dm-older',
              projectId: 'p1',
              peer: { id: 'u2', type: 'USER', displayName: 'Bob', avatarUrl: null },
              unreadCount: 0,
              latestActivityAt: '2026-12-26T01:00:00Z',
            },
            {
              id: 'dm-latest',
              projectId: 'p1',
              peer: { id: 'a1', type: 'AGENT', displayName: 'Qgent', avatarUrl: null },
              unreadCount: 0,
              latestActivityAt: '2026-12-26T04:00:00Z',
            },
          ],
          page: { nextCursor: null, hasMore: false },
        })
      }
      if (url === '/api/v1/projects/p1/topics/t1/members' && method === 'GET') {
        return jsonResponse({ data: [] })
      }
      if (url.startsWith('/api/v1/projects/p1/topics/t1/messages') && method === 'GET') {
        return jsonResponse({ data: [], page: { nextCursor: null, hasMore: false } })
      }
      if (
        url.startsWith('/api/v1/projects/p1/direct-messages/dm-latest/messages') &&
        method === 'GET'
      ) {
        return jsonResponse({
          data: [
            {
              id: 'dm-msg-1',
              topicId: 'dm-latest',
              sequence: 1,
              type: 'TEXT',
              content: { text: '你好，这是最近的私聊' },
              senderId: 'a1',
              senderType: 'AGENT',
              senderName: 'Qgent',
              createdAt: '2026-12-26T04:00:00Z',
            },
          ],
          page: { nextCursor: null, hasMore: false },
        })
      }
      if (url === '/api/v1/projects/p1/direct-messages/dm-latest/read' && method === 'POST') {
        return jsonResponse({
          data: { conversationId: 'dm-latest', lastReadSequenceNo: 1, unreadCount: 0 },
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

    const { router } = renderAppAt('/projects/p1/chat?topicId=t1')
    await screen.findByRole('heading', { name: '默认讨论' })

    await user.click(screen.getByRole('tab', { name: /私聊/ }))

    await waitFor(() => {
      expect((router.state.location.search as { dm?: string }).dm).toBe('dm-latest')
    })
    expect(await screen.findByText('你好，这是最近的私聊')).toBeInTheDocument()
  })

  it('aligns own messages right and others/agents left with centered time dividers', async () => {
    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input)
      const method = (init?.method ?? 'GET').toUpperCase()
      if (url === '/api/v1/me' && method === 'GET') {
        return jsonResponse({
          data: {
            user: { id: 'u1', email: 'alice@q.dev', displayName: 'Alice', avatarUrl: null },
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
            name: '核心项目',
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
              memberCount: 3,
              unreadCount: 0,
              mentionedUnread: 0,
            },
          ],
          page: { nextCursor: null, hasMore: false },
        })
      }
      if (url.startsWith('/api/v1/projects/p1/direct-messages?') && method === 'GET') {
        return jsonResponse({ data: [], page: { nextCursor: null, hasMore: false } })
      }
      if (url === '/api/v1/projects/p1/topics/t1/members' && method === 'GET') {
        return jsonResponse({
          data: [
            { id: 'u1', displayName: 'Alice', memberType: 'USER', email: 'alice@q.dev' },
            { id: 'u2', displayName: 'Bob', memberType: 'USER', email: 'bob@q.dev' },
            { id: 'a1', displayName: 'Qgent', memberType: 'AGENT', description: '默认助手' },
          ],
        })
      }
      if (url === '/api/v1/projects/p1/topics/t1/read' && method === 'POST') {
        return jsonResponse({ data: { topicId: 't1', lastReadSequenceNo: 3, unreadCount: 0 } })
      }
      if (url.startsWith('/api/v1/projects/p1/topics/t1/messages') && method === 'GET') {
        return jsonResponse({
          data: [
            {
              id: 'm1',
              topicId: 't1',
              sequence: 1,
              type: 'TEXT',
              content: { text: '这是我自己发的消息' },
              senderId: 'u1',
              senderType: 'USER',
              senderName: 'Alice',
              createdAt: '2026-12-27T05:00:00Z',
            },
            {
              id: 'm2',
              topicId: 't1',
              sequence: 2,
              type: 'TEXT',
              content: { text: '这是队友发的回复' },
              senderId: 'u2',
              senderType: 'USER',
              senderName: 'Bob',
              createdAt: '2026-12-27T05:01:00Z',
            },
            {
              id: 'm3',
              topicId: 't1',
              sequence: 3,
              type: 'TEXT',
              content: { text: '这是 Agent 的总结' },
              senderId: 'a1',
              senderType: 'AGENT',
              senderName: 'Qgent',
              createdAt: '2026-12-27T05:10:00Z',
            },
          ],
          page: { nextCursor: null, hasMore: false },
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

    renderAppAt('/projects/p1/chat?topicId=t1')

    const ownArticle = (await screen.findByText('这是我自己发的消息')).closest('article')
    const otherArticle = screen.getByText('这是队友发的回复').closest('article')
    const agentArticle = screen.getByText('这是 Agent 的总结').closest('article')

    expect(ownArticle).toHaveAttribute('data-align', 'self')
    expect(otherArticle).toHaveAttribute('data-align', 'other')
    expect(agentArticle).toHaveAttribute('data-align', 'agent')
    expect(within(otherArticle as HTMLElement).getByText('Bob')).toBeInTheDocument()
    expect(within(agentArticle as HTMLElement).getByText('Qgent')).toBeInTheDocument()
    // First message + >5min gap before m3 produce 2 centered time dividers
    expect(document.querySelectorAll('time')).toHaveLength(2)
  })

  it('shows only active agent count in header, renders plan above run when present, hides empty plan, switches runs via dropdown, and toggles step collapse', async () => {
    const user = userEvent.setup()

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input)
      const method = (init?.method ?? 'GET').toUpperCase()
      if (url === '/api/v1/me' && method === 'GET') {
        return jsonResponse({
          data: {
            user: { id: 'u1', email: 'alice@q.dev', displayName: 'Alice', avatarUrl: null },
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
            name: '核心项目',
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
        return jsonResponse({ data: [], page: { nextCursor: null, hasMore: false } })
      }
      if (url === '/api/v1/projects/p1/topics/t1/members' && method === 'GET') {
        return jsonResponse({ data: [] })
      }
      if (url.startsWith('/api/v1/projects/p1/topics/t1/messages') && method === 'GET') {
        return jsonResponse({ data: [], page: { nextCursor: null, hasMore: false } })
      }
      if (url.startsWith('/api/v1/projects/p1/agent-runs?') && method === 'GET') {
        return jsonResponse({
          data: [
            {
              runId: 'run-active',
              projectId: 'p1',
              topicId: 't1',
              agentId: 'a1',
              agentName: 'Qgent',
              canCancel: true,
              status: 'RUNNING',
              activity: '正在工作',
              rounds: 2,
              promptTokens: 2048,
              cachedTokens: 1024,
              cacheHitRate: 0.5,
              revision: 2,
              steps: [
                { stepId: 's1', sequence: 1, summary: '读取控制器源码', status: 'SUCCEEDED' },
                { stepId: 's2', sequence: 2, summary: '执行单元测试', status: 'SUCCEEDED' },
              ],
              createdAt: '2026-12-27T11:55:00Z',
            },
            {
              runId: 'run-old',
              projectId: 'p1',
              topicId: 't1',
              agentId: 'a2',
              agentName: 'Reviewer',
              canCancel: false,
              status: 'SUCCEEDED',
              activity: '审查完成',
              rounds: 1,
              promptTokens: 800,
              cachedTokens: 0,
              cacheHitRate: 0,
              revision: 1,
              steps: [{ stepId: 's3', sequence: 1, summary: '检查 PR diff', status: 'SUCCEEDED' }],
              createdAt: '2026-12-27T11:40:00Z',
            },
          ],
        })
      }
      if (url.startsWith('/api/v1/projects/p1/agent-plans?') && method === 'GET') {
        return jsonResponse({
          data: [
            {
              projectId: 'p1',
              topicId: 't1',
              agentId: 'a1',
              agentName: 'Qgent',
              steps: [
                { content: '梳理运行面板结构', status: 'COMPLETED' },
                { content: '补齐折叠步骤交互', status: 'IN_PROGRESS' },
              ],
              completedCount: 1,
              totalCount: 2,
              revision: 1,
            },
          ],
        })
      }
      throw new Error(`Unexpected request: ${method} ${url}`)
    })

    renderAppAt('/projects/p1/chat?topicId=t1')

    // Header counts only active running agents (1, not total 2)
    const headerRunBtn = await screen.findByRole('button', { name: '运行中 (1)' })
    await user.click(headerRunBtn)

    const panel = await screen.findByLabelText('Agent 运行与计划')

    // Plan section appears above run overview section
    const planSection = within(panel).getByRole('region', { name: '计划清单' })
    const overviewSection = within(panel).getByRole('region', { name: '本次运行概览' })
    expect(
      Boolean(
        planSection.compareDocumentPosition(overviewSection) & Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true)

    // Execution steps collapsed by default -> retains latest step summary instead of reverting to generic "正在工作"
    expect(within(panel).getByText('执行单元测试')).toBeInTheDocument()
    expect(within(panel).queryByText('正在工作')).not.toBeInTheDocument()
    expect(within(panel).queryByText('读取控制器源码')).not.toBeInTheDocument()

    // Expand steps -> shows full step list
    await user.click(within(panel).getByRole('button', { name: /执行步骤/ }))
    expect(within(panel).getByText('读取控制器源码')).toBeInTheDocument()

    // Switch to another run without a plan -> plan section disappears
    await user.click(within(panel).getByRole('button', { name: '切换近期运行' }))
    await user.click(await screen.findByRole('button', { name: /Reviewer · 已完成/ }))
    expect(within(panel).queryByRole('region', { name: '计划清单' })).not.toBeInTheDocument()
    expect(within(panel).getByText('检查 PR diff')).toBeInTheDocument()
  })
})
