import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { authKeys } from '@/entities/auth'
import { githubKeys } from '@/entities/github'
import { clearSessionTokens, setSessionTokens } from '@/shared/api/http'
import { jsonResponse, renderAppAt } from '@/test/renderApp'

describe('ProfileSettingsPage external workflow', () => {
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

  it('saves display name, preserves unsaved drafts across refreshes, and confirms avatar without redundant PATCH /me', async () => {
    const user = userEvent.setup()
    let currentUser = {
      id: 'u1',
      email: 'alice@q.dev',
      displayName: 'Alice',
      avatarUrl: null as string | null,
    }
    const callOrder: string[] = []

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input)
      const method = (init?.method ?? 'GET').toUpperCase()
      callOrder.push(`${method} ${url}`)

      if (url === '/api/v1/me' && method === 'GET') {
        return jsonResponse({ data: { user: currentUser, projects: [] } })
      }
      if (url === '/api/v1/me' && method === 'PATCH') {
        const body = JSON.parse(String(init?.body)) as { displayName?: string }
        currentUser = { ...currentUser, displayName: body.displayName ?? currentUser.displayName }
        return jsonResponse({ data: currentUser })
      }
      if (url === '/api/v1/me/avatar/credential' && method === 'POST') {
        return jsonResponse({
          data: {
            objectKey: 'avatars/u1/v2.png',
            uploadUrl: 'https://oss.example/avatars/u1/v2.png',
            headers: { 'x-test': '1' },
          },
        })
      }
      if (url === 'https://oss.example/avatars/u1/v2.png' && method === 'PUT') {
        return new Response(null, { status: 200 })
      }
      if (url === '/api/v1/me/avatar/confirm' && method === 'POST') {
        currentUser = { ...currentUser, avatarUrl: 'https://cdn.example/avatars/u1/v2.png' }
        return jsonResponse({ data: { avatarUrl: currentUser.avatarUrl } })
      }
      if (url === '/api/v1/notifications' && method === 'GET') return jsonResponse({ data: [] })
      if (url === '/api/v1/integrations/github/installations') return jsonResponse({ data: [] })
      if (url.startsWith('/api/v1/projects?') && method === 'GET') {
        return jsonResponse({ data: [], page: { nextCursor: null, hasMore: false } })
      }
      throw new Error(`Unexpected request: ${method} ${url}`)
    })

    const { queryClient } = renderAppAt('/settings')

    // 1. Draft survives background /me refresh
    const nameInput = await screen.findByLabelText('显示名称')
    await user.clear(nameInput)
    await user.type(nameInput, 'Alice Draft')

    currentUser = { ...currentUser, displayName: 'Alice Remote' }
    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: authKeys.me })
    })
    await waitFor(() => expect(screen.getByText('Alice Remote')).toBeInTheDocument())
    expect(nameInput).toHaveValue('Alice Draft')

    // 2. Save display name
    await user.click(screen.getByRole('button', { name: '保存资料' }))
    await waitFor(() => expect(screen.getByText('Alice Draft')).toBeInTheDocument())

    const patchCountBeforeAvatar = callOrder.filter((entry) => entry === 'PATCH /api/v1/me').length

    // 3. Upload avatar -> credential -> PUT -> confirm, with NO subsequent PATCH /me
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement
    const avatarFile = new File(['png-bytes'], 'me.png', { type: 'image/png' })
    fireEvent.change(fileInput, { target: { files: [avatarFile] } })

    await waitFor(() => {
      const img = document.querySelector('img[src="https://cdn.example/avatars/u1/v2.png"]')
      expect(img).not.toBeNull()
    })

    const credIdx = callOrder.indexOf('POST /api/v1/me/avatar/credential')
    const putIdx = callOrder.indexOf('PUT https://oss.example/avatars/u1/v2.png')
    const confirmIdx = callOrder.indexOf('POST /api/v1/me/avatar/confirm')
    expect(credIdx).toBeGreaterThan(-1)
    expect(putIdx).toBeGreaterThan(credIdx)
    expect(confirmIdx).toBeGreaterThan(putIdx)
    expect(callOrder.filter((entry) => entry === 'PATCH /api/v1/me').length).toBe(
      patchCountBeforeAvatar,
    )
    expect(fileInput.value).toBe('')
  })

  it('shows load error state with retry when /me fails initially', async () => {
    const user = userEvent.setup()
    let failOnce = true
    fetchMock.mockImplementation(async (input) => {
      const url = String(input)
      if (url === '/api/v1/me') {
        if (failOnce) {
          failOnce = false
          return jsonResponse({ error: { code: 'TEMP', message: '服务暂不可用' } }, 503)
        }
        return jsonResponse({
          data: {
            user: { id: 'u1', email: 'alice@q.dev', displayName: 'Alice', avatarUrl: null },
            projects: [],
          },
        })
      }
      if (url === '/api/v1/notifications') return jsonResponse({ data: [] })
      if (url === '/api/v1/integrations/github/installations') return jsonResponse({ data: [] })
      if (url.startsWith('/api/v1/projects?')) {
        return jsonResponse({ data: [], page: { nextCursor: null, hasMore: false } })
      }
      throw new Error(`Unexpected request: ${url}`)
    })

    renderAppAt('/settings')
    expect(await screen.findByText('个人资料加载失败')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '重试' }))
    expect(await screen.findByLabelText('显示名称')).toHaveValue('Alice')
  })

  it('starts authorization in personal settings and consumes the GitHub callback', async () => {
    const user = userEvent.setup()
    const showSuccess = vi.spyOn(toast, 'success')
    const showError = vi.spyOn(toast, 'error')
    const installationsUrl = '/api/v1/integrations/github/installations'
    const installation = {
      id: 'inst-1',
      userId: 'u1',
      providerInstallationId: '9001',
      accountLogin: 'qgents-org',
      accountType: 'Organization',
      suspended: true,
    }
    let connected = false
    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input)
      if (url === '/api/v1/me') {
        return jsonResponse({
          data: {
            user: { id: 'u1', email: 'alice@q.dev', displayName: 'Alice', avatarUrl: null },
            projects: [],
          },
        })
      }
      if (url === installationsUrl && init?.method === 'POST') {
        return jsonResponse({ error: { code: 'GITHUB_ERR', message: '授权暂不可用' } }, 502)
      }
      if (url === installationsUrl) {
        return jsonResponse({ data: connected ? [installation] : [] })
      }
      if (url === `${installationsUrl}/inst-1/sync` && init?.method === 'POST') {
        return jsonResponse({ data: { ...installation, suspended: false } })
      }
      return jsonResponse({ data: [] })
    })

    const { queryClient, router } = renderAppAt('/settings')
    await user.click(await screen.findByRole('tab', { name: '集成' }))
    expect(await screen.findByRole('heading', { name: 'GitHub 授权' })).toBeInTheDocument()
    await user.click(await screen.findByRole('button', { name: '连接 GitHub' }))
    await waitFor(() => expect(showError).toHaveBeenCalledWith('授权暂不可用'))
    expect(fetchMock).toHaveBeenCalledWith(
      installationsUrl,
      expect.objectContaining({ method: 'POST' }),
    )

    // Switch away to general tab first to verify ?githubInstalled=1 auto-switches to the integrations tab
    await user.click(screen.getByRole('tab', { name: '常规' }))
    queryClient.setQueryData(githubKeys.available, [])
    connected = true
    await act(() => router.navigate({ href: '/settings?githubInstalled=1' }))
    expect(await screen.findByText('qgents-org')).toBeInTheDocument()
    expect(screen.getByText('已暂停')).toBeInTheDocument()
    expect(showSuccess).toHaveBeenCalledExactlyOnceWith('GitHub 授权已更新')
    expect(queryClient.getQueryState(githubKeys.available)?.isInvalidated).toBe(true)
    await waitFor(() => expect(router.state.location.href).toBe('/settings'))

    const affectedKeys = [
      githubKeys.repos('p1'),
      githubKeys.prs('p1', 'open'),
      githubKeys.issues('p2', 'closed'),
    ]
    for (const key of affectedKeys) queryClient.setQueryData(key, [])
    await user.click(screen.getByRole('button', { name: '同步 qgents-org' }))
    expect(await screen.findByText('已连接')).toBeInTheDocument()
    for (const key of affectedKeys) expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true)

    await user.click(screen.getByRole('button', { name: '管理授权' }))
    await waitFor(() => expect(showError).toHaveBeenCalledTimes(2))
    expect(
      fetchMock.mock.calls.filter(
        ([url, init]) => url === installationsUrl && init?.method === 'POST',
      ),
    ).toHaveLength(2)
  })
})
