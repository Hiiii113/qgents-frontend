import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { githubKeys } from '@/entities/github'
import { clearSessionTokens, setSessionTokens } from '@/shared/api/http'
import { jsonResponse, renderAppAt } from '@/test/renderApp'

describe('GitHubPage external workflow', () => {
  const fetchMock = vi.fn<typeof fetch>()

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock)
    fetchMock.mockReset()
    setSessionTokens({ accessToken: 'atk', refreshToken: 'rtk' })
  })

  afterEach(() => {
    clearSessionTokens()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('imports from the admin’s own GitHub authorization and refreshes filtered work items', async () => {
    const user = userEvent.setup()
    const showError = vi.spyOn(toast, 'error')
    let failPrOnce = true
    const installations = [
      {
        id: 'inst-1',
        userId: 'u1',
        providerInstallationId: '9001',
        accountLogin: 'qgents-org',
        accountType: 'Organization',
        suspended: false,
      },
    ]
    let projectRepos = [
      {
        id: 'r1',
        installationId: 'inst-1',
        providerRepositoryId: 101,
        fullName: 'qgents-org/backend',
        defaultBranch: 'develop',
        htmlUrl: 'https://github.com/qgents-org/backend',
        privateRepository: true,
      },
    ]
    const availableRepos = [
      {
        installationId: 'inst-1',
        repositoryId: 101,
        fullName: 'qgents-org/backend',
        defaultBranch: 'develop',
        htmlUrl: 'https://github.com/qgents-org/backend',
        privateRepository: true,
      },
      {
        installationId: 'inst-1',
        repositoryId: 102,
        fullName: 'qgents-org/frontend',
        defaultBranch: 'develop',
        htmlUrl: 'https://github.com/qgents-org/frontend',
        privateRepository: false,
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
      if (url === '/api/v1/integrations/github/installations' && method === 'GET') {
        return jsonResponse({ data: installations })
      }
      if (url === '/api/v1/integrations/github/repositories' && method === 'GET') {
        return jsonResponse({ data: availableRepos })
      }
      if (url === '/api/v1/projects/p1/repositories' && method === 'GET') {
        return jsonResponse({ data: projectRepos })
      }
      if (url === '/api/v1/projects/p1/repositories' && method === 'POST') {
        expect(JSON.parse(String(init?.body))).toEqual({
          installationId: 'inst-1',
          repositoryId: 102,
        })
        const added = {
          id: 'r2',
          installationId: 'inst-1',
          providerRepositoryId: 102,
          fullName: 'qgents-org/frontend',
          defaultBranch: 'develop',
          htmlUrl: 'https://github.com/qgents-org/frontend',
          privateRepository: false,
        }
        projectRepos = [...projectRepos, added]
        return jsonResponse({ data: added }, 201)
      }
      if (url === '/api/v1/projects/p1/repositories/r1' && method === 'DELETE') {
        projectRepos = projectRepos.filter((r) => r.id !== 'r1')
        return new Response(null, { status: 204 })
      }
      if (url.startsWith('/api/v1/projects/p1/github/pull-requests?') && method === 'GET') {
        if (failPrOnce) {
          failPrOnce = false
          return jsonResponse({ error: { code: 'GITHUB_ERR', message: 'GitHub 暂时不可用' } }, 502)
        }
        const params = new URL(url, 'http://localhost').searchParams
        const state = params.get('state')
        return jsonResponse({
          data:
            state === 'closed'
              ? [
                  {
                    repository: 'qgents-org/frontend',
                    number: 11,
                    title: params.get('refresh') === 'true' ? '已刷新 PR' : '重构代码页',
                    state: 'closed',
                    merged: true,
                    author: 'alice',
                    htmlUrl: 'https://github.com/qgents-org/frontend/pull/11',
                    updatedAt: '2026-12-26T10:00:00Z',
                  },
                ]
              : [
                  {
                    repository: 'qgents-org/frontend',
                    number: 12,
                    title: '新增外部测试',
                    state: 'open',
                    merged: false,
                    author: 'alice',
                    htmlUrl: 'https://github.com/qgents-org/frontend/pull/12',
                    updatedAt: '2026-12-26T11:00:00Z',
                  },
                ],
        })
      }
      if (url.startsWith('/api/v1/projects/p1/github/issues?') && method === 'GET') {
        const params = new URL(url, 'http://localhost').searchParams
        if (params.get('refresh') === 'true') {
          return jsonResponse({ error: { code: 'GITHUB_ERR', message: '刷新失败' } }, 502)
        }
        return jsonResponse({
          data: [
            {
              repository: 'qgents-org/frontend',
              number: 42,
              title: '补齐错误重试状态',
              state: 'open',
              author: 'bob',
              htmlUrl: 'https://github.com/qgents-org/frontend/issues/42',
              updatedAt: '2026-12-26T09:00:00Z',
            },
          ],
        })
      }
      throw new Error(`Unexpected request: ${method} ${url}`)
    })

    const { queryClient } = renderAppAt('/projects/p1/github')
    expect(await screen.findByRole('heading', { name: 'GitHub' })).toBeInTheDocument()
    const nav = screen.getByRole('link', { name: 'GitHub' })
    expect(nav).toHaveAttribute('href', '/projects/p1/github')
    expect(nav).toHaveAttribute('aria-current', 'page')
    expect(screen.queryByRole('button', { name: '管理授权' })).not.toBeInTheDocument()
    const importButton = await screen.findByRole('button', { name: '导入仓库' })
    expect(
      fetchMock.mock.calls.some(([url]) => String(url).includes('/integrations/github/')),
    ).toBe(false)

    const prKey = githubKeys.prs('p1', 'closed')
    const issueKey = githubKeys.issues('p1', 'closed')
    queryClient.setQueryData(prKey, [])
    queryClient.setQueryData(issueKey, [])
    await user.click(importButton)
    const dialog = await screen.findByRole('dialog')
    expect(await within(dialog).findByRole('button', { name: '已导入' })).toBeDisabled()
    const frontendRow = (await within(dialog).findByText('qgents-org/frontend')).closest('div')
      ?.parentElement as HTMLElement
    await user.click(within(frontendRow).getByRole('button', { name: '导入' }))
    await user.keyboard('{Escape}')
    expect(await screen.findByText('qgents-org/frontend')).toBeInTheDocument()
    expect(queryClient.getQueryState(prKey)?.isInvalidated).toBe(true)
    expect(queryClient.getQueryState(issueKey)?.isInvalidated).toBe(true)

    queryClient.setQueryData(prKey, [])
    queryClient.setQueryData(issueKey, [])
    await user.click(screen.getByRole('button', { name: '移除 qgents-org/backend' }))
    await waitFor(() => {
      expect(screen.queryByText('qgents-org/backend')).not.toBeInTheDocument()
    })
    expect(queryClient.getQueryState(prKey)?.isInvalidated).toBe(true)
    expect(queryClient.getQueryState(issueKey)?.isInvalidated).toBe(true)

    await user.click(screen.getByRole('tab', { name: 'Pull Requests' }))
    expect(await screen.findByText('Pull Requests 加载失败')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '重试' }))
    expect(await screen.findByText('新增外部测试')).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: '已关闭' }))
    expect(await screen.findByText('重构代码页')).toBeInTheDocument()
    expect(screen.getByText('Merged')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '刷新' }))
    expect(await screen.findByText('已刷新 PR')).toBeInTheDocument()
    expect(queryClient.getQueryData(prKey)).toEqual([
      expect.objectContaining({ title: '已刷新 PR' }),
    ])

    await user.click(screen.getByRole('tab', { name: 'Issues' }))
    expect(await screen.findByText('补齐错误重试状态')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '刷新' }))
    await waitFor(() => expect(showError).toHaveBeenCalledWith('刷新失败'))
    expect(screen.getByText('补齐错误重试状态')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/projects/p1/github/issues?state=closed&refresh=true',
      expect.anything(),
    )

    await user.click(screen.getByRole('tab', { name: 'Pull Requests' }))
    expect(screen.getByText('已刷新 PR')).toBeInTheDocument()
    expect(
      fetchMock.mock.calls.filter(([url]) =>
        /\/github\/pull-requests\?state=closed(?:&refresh=false)?$/.test(String(url)),
      ),
    ).toHaveLength(1)
  })

  it.each([
    { role: 'PROJECT_ADMIN', suspended: false, bound: false },
    { role: 'PROJECT_ADMIN', suspended: true, bound: true },
    { role: 'PROJECT_MEMBER', suspended: false, bound: true },
  ])(
    'gates importing by role and active authorization ($role, $suspended, $bound)',
    async ({ role, suspended, bound }) => {
      const user = userEvent.setup()
      fetchMock.mockImplementation(async (input) => {
        const url = String(input)
        if (url === '/api/v1/me') {
          return jsonResponse({
            data: {
              user: { id: 'u1', email: 'alice@q.dev', displayName: 'Alice', avatarUrl: null },
              projects: [],
            },
          })
        }
        if (url === '/api/v1/projects/p1') {
          return jsonResponse({
            data: { id: 'p1', name: '核心项目', role, status: 'ACTIVE' },
          })
        }
        if (url === '/api/v1/integrations/github/installations') {
          return jsonResponse({
            data: bound
              ? [
                  {
                    id: 'inst-1',
                    userId: 'u1',
                    providerInstallationId: '9001',
                    accountLogin: 'alice',
                    accountType: 'User',
                    suspended,
                  },
                ]
              : [],
          })
        }
        return jsonResponse({ data: [] })
      })

      const { router } = renderAppAt('/projects/p1/github')
      expect(await screen.findByText('暂无已导入仓库')).toBeInTheDocument()
      if (role === 'PROJECT_MEMBER') {
        expect(screen.queryByRole('button', { name: '导入仓库' })).not.toBeInTheDocument()
        expect(
          fetchMock.mock.calls.some(([url]) => String(url).includes('/integrations/github/')),
        ).toBe(false)
        return
      }

      await user.click(await screen.findByRole('button', { name: '导入仓库' }))
      const dialog = await screen.findByRole('dialog')
      const settingsLink = await within(dialog).findByRole('link', { name: '前往个人设置' })
      expect(settingsLink).toHaveAttribute('href', '/settings')
      expect(
        fetchMock.mock.calls.some(([url]) =>
          String(url).endsWith('/integrations/github/repositories'),
        ),
      ).toBe(false)
      await user.click(settingsLink)
      await waitFor(() => expect(router.state.location.pathname).toBe('/settings'))
    },
  )
})
