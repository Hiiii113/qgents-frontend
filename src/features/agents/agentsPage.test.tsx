import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearSessionTokens, setSessionTokens } from '@/shared/api/http'
import { jsonResponse, renderAppAt } from '@/test/renderApp'

interface MockAgent {
  id: string
  name: string
  description: string
  defaultAgent: boolean
  status: 'ACTIVE' | 'DISABLED' | 'PENDING'
  avatarUrl: null
}

describe('AgentsPage external workflow', () => {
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

  it('requests includeDisabled=true for admins, supports disable->enable cycle, and preserves application form on failure', async () => {
    const user = userEvent.setup()
    let failApplyOnce = true
    let agents: MockAgent[] = [
      {
        id: 'a1',
        name: 'Qgent',
        description: '默认助手',
        defaultAgent: true,
        status: 'ACTIVE',
        avatarUrl: null,
      },
      {
        id: 'a2',
        name: 'Reviewer',
        description: '代码评审专家',
        defaultAgent: false,
        status: 'ACTIVE',
        avatarUrl: null,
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
      if (url.startsWith('/api/v1/projects/p1/agents') && method === 'GET') {
        const includeDisabled =
          new URL(url, 'http://localhost').searchParams.get('includeDisabled') === 'true'
        const list = includeDisabled ? agents : agents.filter((a) => a.status === 'ACTIVE')
        return jsonResponse({ data: list })
      }
      if (url === '/api/v1/projects/p1/agents/a2/disable' && method === 'POST') {
        agents = agents.map((a) => (a.id === 'a2' ? { ...a, status: 'DISABLED' } : a))
        return jsonResponse({ data: agents.find((a) => a.id === 'a2') })
      }
      if (url === '/api/v1/projects/p1/agents/a2/enable' && method === 'POST') {
        agents = agents.map((a) => (a.id === 'a2' ? { ...a, status: 'ACTIVE' } : a))
        return jsonResponse({ data: agents.find((a) => a.id === 'a2') })
      }
      if (url === '/api/v1/projects/p1/agents/applications' && method === 'POST') {
        if (failApplyOnce) {
          failApplyOnce = false
          return jsonResponse({ error: { code: 'CONFLICT', message: '名称重复' } }, 409)
        }
        const body = JSON.parse(String(init?.body)) as {
          name: string
          description?: string
          systemPrompt: string
        }
        expect(body).toEqual({
          name: 'ReleaseBot',
          description: '发布助理',
          systemPrompt: '只负责核对发布清单',
        })
        return jsonResponse(
          {
            data: {
              id: 'a3',
              name: body.name,
              description: body.description ?? '',
              defaultAgent: false,
              status: 'PENDING',
              avatarUrl: null,
            },
          },
          201,
        )
      }
      throw new Error(`Unexpected request: ${method} ${url}`)
    })

    renderAppAt('/projects/p1/agents')

    expect(await screen.findByText('Reviewer')).toBeInTheDocument()

    // Admin disables Reviewer -> stays visible via includeDisabled=true and can be re-enabled
    const reviewerCard = screen.getByText('Reviewer').closest('article') as HTMLElement
    await user.click(within(reviewerCard).getByRole('button', { name: '停用' }))
    expect(await within(reviewerCard).findByText('已停用')).toBeInTheDocument()
    await user.click(within(reviewerCard).getByRole('button', { name: '启用' }))
    expect(await within(reviewerCard).findByText('已启用')).toBeInTheDocument()

    // Apply for a custom Agent -> failure retains trimmed draft, retry succeeds and closes dialog
    await user.click(screen.getByRole('button', { name: '申请 Agent' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('名称'), '  ReleaseBot  ')
    await user.type(within(dialog).getByLabelText('简介'), '  发布助理  ')
    await user.type(within(dialog).getByLabelText('系统提示词'), '  只负责核对发布清单  ')
    await user.click(within(dialog).getByRole('button', { name: '提交' }))

    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeInTheDocument()
    })
    expect(within(dialog).getByLabelText('名称')).toHaveValue('  ReleaseBot  ')

    await user.click(within(dialog).getByRole('button', { name: '提交' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })

  it('hides write controls on archived projects and omits includeDisabled for non-admin members', async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = String(input)
      if (url === '/api/v1/me') {
        return jsonResponse({
          data: {
            user: { id: 'u2', email: 'member@q.dev', displayName: 'Member', avatarUrl: null },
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
            name: '归档项目',
            description: '',
            role: 'PROJECT_MEMBER',
            status: 'ARCHIVED',
            memberCount: 2,
            avatarUrl: null,
          },
        })
      }
      if (url === '/api/v1/projects/p1/agents') {
        return jsonResponse({
          data: [
            {
              id: 'a1',
              name: 'Qgent',
              description: '默认助手',
              defaultAgent: true,
              status: 'ACTIVE',
              avatarUrl: null,
            },
          ],
        })
      }
      throw new Error(`Unexpected request: ${url}`)
    })

    renderAppAt('/projects/p1/agents')
    expect(await screen.findByText('Qgent')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '申请 Agent' })).not.toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes('includeDisabled=true'))).toBe(
      false,
    )
  })
})
