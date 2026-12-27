import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearSessionTokens, setSessionTokens } from '@/shared/api/http'
import { jsonResponse, renderAppAt } from '@/test/renderApp'

describe('CodePage external workflow', () => {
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

  it('syncs installations, imports and removes repositories, switches PR/Issue tabs with filters, and recovers from errors', async () => {
    const user = userEvent.setup()
    let failPrOnce = true
    let installations = [
      {
        id: 'inst-1',
        providerInstallationId: '9001',
        accountLogin: 'qgents-org',
        accountType: 'Organization',
        suspended: true,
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
      if (url === '/api/v1/projects/p1/integrations/github/installations' && method === 'GET') {
        return jsonResponse({ data: installations })
      }
      if (
        url === '/api/v1/projects/p1/integrations/github/installations/inst-1/sync' &&
        method === 'POST'
      ) {
        installations = installations.map((i) =>
          i.id === 'inst-1' ? { ...i, suspended: false } : i,
        )
        return jsonResponse({ data: installations[0] })
      }
      if (url === '/api/v1/projects/p1/integrations/github/repositories' && method === 'GET') {
        return jsonResponse({ data: availableRepos })
      }
      if (url === '/api/v1/projects/p1/repositories' && method === 'GET') {
        return jsonResponse({ data: projectRepos })
      }
      if (url === '/api/v1/projects/p1/repositories' && method === 'POST') {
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
        const state = new URL(url, 'http://localhost').searchParams.get('state')
        return jsonResponse({
          data:
            state === 'closed'
              ? [
                  {
                    repository: 'qgents-org/frontend',
                    number: 11,
                    title: '重构代码页',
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

    renderAppAt('/projects/p1/code')

    // 1. Sync installation flips badge from 已暂停 to 已连接 and shows 管理授权 entry
    expect(await screen.findByText('已暂停')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '管理授权' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '新增安装' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '同步 qgents-org' }))
    expect(await screen.findByText('已连接')).toBeInTheDocument()

    // 2. Import repository and remove existing repository
    await user.click(screen.getByRole('button', { name: '导入仓库' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('button', { name: '去 GitHub 调整授权' })).toBeInTheDocument()
    const frontendRow = (await within(dialog).findByText('qgents-org/frontend')).closest('div')
      ?.parentElement as HTMLElement
    await user.click(within(frontendRow).getByRole('button', { name: '导入' }))
    await user.keyboard('{Escape}')
    expect(await screen.findByText('qgents-org/frontend')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '移除 qgents-org/backend' }))
    await waitFor(() => {
      expect(screen.queryByText('qgents-org/backend')).not.toBeInTheDocument()
    })

    // 3. Switch to Pull Requests -> fails once with explicit error + retry -> succeeds & filters closed/merged
    await user.click(screen.getByRole('tab', { name: 'Pull Requests' }))
    expect(await screen.findByText('Pull Requests 加载失败')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '重试' }))
    expect(await screen.findByText('新增外部测试')).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: '已关闭' }))
    expect(await screen.findByText('重构代码页')).toBeInTheDocument()
    expect(screen.getByText('Merged')).toBeInTheDocument()

    // 4. Switch to Issues tab
    await user.click(screen.getByRole('tab', { name: 'Issues' }))
    expect(await screen.findByText('补齐错误重试状态')).toBeInTheDocument()
  })
})
