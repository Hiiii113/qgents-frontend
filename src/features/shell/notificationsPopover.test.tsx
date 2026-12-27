import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearSessionTokens, setSessionTokens } from '@/shared/api/http'
import { jsonResponse, renderAppAt } from '@/test/renderApp'

describe('NotificationsPopover external workflow', () => {
  const fetchMock = vi.fn<typeof fetch>()

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock)
    fetchMock.mockReset()
    setSessionTokens({ accessToken: 'atk', refreshToken: 'rtk' })
    Element.prototype.scrollIntoView = vi.fn()
  })

  afterEach(() => {
    clearSessionTokens()
    vi.unstubAllGlobals()
  })

  it('recovers from load failure, navigates while marking read (surviving mark-read failure), and supports mark-all-read', async () => {
    const user = userEvent.setup()
    let failListOnce = true
    let failMarkOneOnce = true
    let notifications = [
      {
        id: 'n1',
        kind: 'MENTION',
        title: 'Alice 在架构讨论中提到了你',
        description: '请看下 PR #104',
        projectId: 'p1',
        topicId: 't1',
        isRead: false,
        createdAt: '2026-12-26T12:00:00Z',
      },
      {
        id: 'n2',
        kind: 'MENTION',
        title: 'Bob 发来一条消息',
        description: '部署已完成',
        projectId: 'p1',
        topicId: null,
        isRead: false,
        createdAt: '2026-12-26T12:05:00Z',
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
      if (url === '/api/v1/notifications' && method === 'GET') {
        if (failListOnce) {
          failListOnce = false
          return jsonResponse({ error: { code: 'ERR', message: '通知服务超时' } }, 503)
        }
        return jsonResponse({ data: notifications })
      }
      if (url === '/api/v1/notifications/n1/read' && method === 'POST') {
        if (failMarkOneOnce) {
          failMarkOneOnce = false
          return jsonResponse({ error: { code: 'ERR', message: '网络异常' } }, 500)
        }
        notifications = notifications.map((n) => (n.id === 'n1' ? { ...n, isRead: true } : n))
        return new Response(null, { status: 204 })
      }
      if (url === '/api/v1/notifications/read-all' && method === 'POST') {
        notifications = notifications.map((n) => ({ ...n, isRead: true }))
        return new Response(null, { status: 204 })
      }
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
          data: [{ id: 't1', projectId: 'p1', title: '架构讨论', defaultTopic: true }],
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
        return jsonResponse({ data: [] })
      }
      if (url.startsWith('/api/v1/projects/p1/agent-plans?') && method === 'GET') {
        return jsonResponse({ data: [] })
      }
      throw new Error(`Unexpected request: ${method} ${url}`)
    })

    const { router } = renderAppAt('/projects')

    // 1. Open popover -> shows explicit error + retry button (NOT "暂无通知")
    await user.click(await screen.findByRole('button', { name: '通知中心' }))
    expect(await screen.findByText('通知服务超时')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '重试' }))
    expect(await screen.findByText('Alice 在架构讨论中提到了你')).toBeInTheDocument()

    // 2. Click unread notification -> navigates even when mark-read fails, unread count stays 2
    await user.click(screen.getByText('Alice 在架构讨论中提到了你'))
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/projects/p1/chat')
      expect((router.state.location.search as { topicId?: string }).topicId).toBe('t1')
    })
    expect(screen.getByRole('button', { name: '通知中心（2 条未读）' })).toBeInTheDocument()

    // 3. Reopen and mark all read -> unread badge clears
    await user.click(screen.getByRole('button', { name: '通知中心（2 条未读）' }))
    await user.click(await screen.findByRole('button', { name: '全部已读' }))
    await waitFor(() => {
      expect(screen.getByRole('button', { name: '通知中心' })).toBeInTheDocument()
    })
  })
})
