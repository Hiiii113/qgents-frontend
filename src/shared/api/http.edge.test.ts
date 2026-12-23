import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  apiRequest,
  clearSessionTokens,
  getSessionTokens,
  setOnSessionExpired,
  setSessionTokens,
} from './http'

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('apiRequest session safety edges', () => {
  const fetchMock = vi.fn<typeof fetch>()

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock)
    fetchMock.mockReset()
    clearSessionTokens()
    setOnSessionExpired(null)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('never retries a 401 with tokens from a newer session epoch', async () => {
    setSessionTokens({ accessToken: 'acc-a', refreshToken: 'ref-a' })
    let respond!: (response: Response) => void
    fetchMock.mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          respond = resolve
        }),
    )

    const pending = apiRequest('/api/v1/me')
    setSessionTokens({ accessToken: 'acc-b', refreshToken: 'ref-b' })
    respond(jsonResponse({ error: { code: 'unauthorized', message: 'expired' } }, 401))

    await expect(pending).rejects.toMatchObject({ name: 'ApiError', status: 401 })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(getSessionTokens()).toEqual({ accessToken: 'acc-b', refreshToken: 'ref-b' })
  })

  it('revokes rotated tokens instead of storing them when logout happens during refresh', async () => {
    setSessionTokens({ accessToken: 'old-acc', refreshToken: 'old-ref' })
    let resolveRefresh!: (response: Response) => void
    let markRefreshStarted!: () => void
    const refreshStarted = new Promise<void>((resolve) => {
      markRefreshStarted = resolve
    })
    const calls: Array<{ url: string; body?: string }> = []

    fetchMock.mockImplementation((input, init) => {
      const url = String(input)
      calls.push({ url, body: typeof init?.body === 'string' ? init.body : undefined })
      if (url === '/api/v1/me') {
        return Promise.resolve(
          jsonResponse({ error: { code: 'unauthorized', message: 'token expired' } }, 401),
        )
      }
      if (url === '/api/v1/auth/refresh') {
        const pending = new Promise<Response>((resolve) => {
          resolveRefresh = resolve
        })
        markRefreshStarted()
        return pending
      }
      if (url === '/api/v1/auth/logout') {
        return Promise.resolve(new Response(null, { status: 204 }))
      }
      return Promise.resolve(
        jsonResponse({ error: { code: 'not_found', message: 'not found' } }, 404),
      )
    })

    const onExpired = vi.fn()
    setOnSessionExpired(onExpired)
    const pending = apiRequest('/api/v1/me')
    await refreshStarted

    clearSessionTokens()
    resolveRefresh(
      jsonResponse({ access_token: 'rot-acc', refresh_token: 'rot-ref', expires_in: 900 }),
    )

    await expect(pending).rejects.toMatchObject({ name: 'ApiError', status: 401 })
    expect(getSessionTokens()).toBeNull()
    expect(onExpired).not.toHaveBeenCalled()

    const refreshCalls = calls.filter((call) => call.url === '/api/v1/auth/refresh')
    expect(refreshCalls).toHaveLength(1)
    const logoutCall = calls.find((call) => call.url === '/api/v1/auth/logout')
    expect(logoutCall).toBeDefined()
    expect(JSON.parse(logoutCall?.body ?? '{}')).toEqual({ refresh_token: 'rot-ref' })
  })

  it('keeps valid tokens when refresh fails with a transient server error', async () => {
    setSessionTokens({ accessToken: 'acc-1', refreshToken: 'ref-1' })
    const onExpired = vi.fn()
    setOnSessionExpired(onExpired)

    fetchMock.mockImplementation(async (input) => {
      const url = String(input)
      if (url === '/api/v1/auth/refresh') {
        return jsonResponse({ error: { code: 'internal_error', message: 'boom' } }, 500)
      }
      return jsonResponse({ error: { code: 'unauthorized', message: 'expired' } }, 401)
    })

    await expect(apiRequest('/api/v1/me')).rejects.toMatchObject({ status: 500 })
    expect(getSessionTokens()).toEqual({ accessToken: 'acc-1', refreshToken: 'ref-1' })
    expect(onExpired).not.toHaveBeenCalled()
  })

  it('does not wipe newer tokens when a stale refresh fails with 401', async () => {
    setSessionTokens({ accessToken: 'acc-old', refreshToken: 'ref-old' })
    const onExpired = vi.fn()
    setOnSessionExpired(onExpired)
    let resolveRefresh!: (response: Response) => void
    let markRefreshStarted!: () => void
    const refreshStarted = new Promise<void>((resolve) => {
      markRefreshStarted = resolve
    })

    fetchMock.mockImplementation((input) => {
      const url = String(input)
      if (url === '/api/v1/me') {
        return Promise.resolve(
          jsonResponse({ error: { code: 'unauthorized', message: 'expired' } }, 401),
        )
      }
      if (url === '/api/v1/auth/refresh') {
        const pending = new Promise<Response>((resolve) => {
          resolveRefresh = resolve
        })
        markRefreshStarted()
        return pending
      }
      return Promise.resolve(
        jsonResponse({ error: { code: 'not_found', message: 'not found' } }, 404),
      )
    })

    const pending = apiRequest('/api/v1/me')
    await refreshStarted

    localStorage.setItem(
      'qgents.session',
      JSON.stringify({ accessToken: 'acc-other-tab', refreshToken: 'ref-other-tab' }),
    )
    resolveRefresh(
      jsonResponse({ error: { code: 'invalid_token', message: 'invalid token' } }, 401),
    )

    await expect(pending).rejects.toMatchObject({ name: 'ApiError', status: 401 })
    expect(getSessionTokens()).toEqual({
      accessToken: 'acc-other-tab',
      refreshToken: 'ref-other-tab',
    })
    expect(onExpired).not.toHaveBeenCalled()
  })

  it('rejects with AbortError when aborted while awaiting shared refresh', async () => {
    setSessionTokens({ accessToken: 'acc-1', refreshToken: 'ref-1' })
    let resolveRefresh!: (response: Response) => void
    let markRefreshStarted!: () => void
    const refreshStarted = new Promise<void>((resolve) => {
      markRefreshStarted = resolve
    })

    fetchMock.mockImplementation((input) => {
      const url = String(input)
      if (url === '/api/v1/me') {
        return Promise.resolve(
          jsonResponse({ error: { code: 'unauthorized', message: 'expired' } }, 401),
        )
      }
      if (url === '/api/v1/auth/refresh') {
        const pending = new Promise<Response>((resolve) => {
          resolveRefresh = resolve
        })
        markRefreshStarted()
        return pending
      }
      return Promise.resolve(
        jsonResponse({ error: { code: 'not_found', message: 'not found' } }, 404),
      )
    })

    const controller = new AbortController()
    const pending = apiRequest('/api/v1/me', { signal: controller.signal })
    await refreshStarted
    controller.abort()

    await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
    resolveRefresh(
      jsonResponse({ access_token: 'new-acc', refresh_token: 'new-ref', expires_in: 900 }),
    )
    await vi.waitFor(() => {
      expect(getSessionTokens()).toEqual({ accessToken: 'new-acc', refreshToken: 'new-ref' })
    })
  })

  it('clears session and notifies once when the retried request is still 401', async () => {
    setSessionTokens({ accessToken: 'acc-1', refreshToken: 'ref-1' })
    const onExpired = vi.fn()
    setOnSessionExpired(onExpired)
    let refreshCount = 0

    fetchMock.mockImplementation(async (input) => {
      const url = String(input)
      if (url === '/api/v1/auth/refresh') {
        refreshCount += 1
        return jsonResponse({ access_token: 'new-acc', refresh_token: 'new-ref', expires_in: 900 })
      }
      return jsonResponse({ error: { code: 'unauthorized', message: 'expired' } }, 401)
    })

    await expect(apiRequest('/api/v1/me')).rejects.toMatchObject({ name: 'ApiError', status: 401 })
    expect(refreshCount).toBe(1)
    expect(getSessionTokens()).toBeNull()
    expect(onExpired).toHaveBeenCalledTimes(1)
  })
})
