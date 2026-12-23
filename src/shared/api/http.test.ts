import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ApiError,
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

describe('apiRequest HTTP client', () => {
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

  it('attaches Bearer token and parses uniform qgents-go ApiError envelopes', async () => {
    setSessionTokens({ accessToken: 'tok-1', refreshToken: 'ref-1' })

    fetchMock.mockResolvedValueOnce(
      jsonResponse({ error: { code: 'forbidden', message: 'access denied' } }, 403),
    )

    await expect(apiRequest('/api/v1/projects')).rejects.toMatchObject({
      name: 'ApiError',
      status: 403,
      code: 'forbidden',
      message: 'access denied',
    })

    const [url, init] = fetchMock.mock.calls[0] ?? []
    expect(url).toBe('/api/v1/projects')
    const headers = new Headers(init?.headers)
    expect(headers.get('Authorization')).toBe('Bearer tok-1')
  })

  it('deduplicates concurrent 401 refresh calls (single-flight) and retries both requests', async () => {
    setSessionTokens({ accessToken: 'expired-tok', refreshToken: 'ref-old' })

    let refreshCount = 0
    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input)
      const authHeader = new Headers(init?.headers).get('Authorization')

      if (url === '/api/v1/auth/refresh') {
        refreshCount += 1
        return jsonResponse({
          access_token: 'fresh-tok',
          refresh_token: 'ref-new',
          expires_in: 900,
        })
      }

      if (authHeader === 'Bearer expired-tok') {
        return jsonResponse({ error: { code: 'unauthorized', message: 'token expired' } }, 401)
      }

      if (authHeader === 'Bearer fresh-tok') {
        return jsonResponse({ ok: true, path: url })
      }

      return jsonResponse({ error: { code: 'unauthorized', message: 'unexpected' } }, 401)
    })

    const [r1, r2] = await Promise.all([
      apiRequest<{ ok: boolean; path: string }>('/api/v1/me'),
      apiRequest<{ ok: boolean; path: string }>('/api/v1/projects'),
    ])

    expect(refreshCount).toBe(1)
    expect(r1).toEqual({ ok: true, path: '/api/v1/me' })
    expect(r2).toEqual({ ok: true, path: '/api/v1/projects' })
    expect(getSessionTokens()).toEqual({
      accessToken: 'fresh-tok',
      refreshToken: 'ref-new',
    })
  })

  it('clears tokens and notifies listener when refresh fails', async () => {
    setSessionTokens({ accessToken: 'expired-tok', refreshToken: 'bad-ref' })
    const onExpired = vi.fn()
    setOnSessionExpired(onExpired)

    fetchMock.mockImplementation(async () =>
      jsonResponse({ error: { code: 'unauthorized', message: 'invalid refresh' } }, 401),
    )

    await expect(apiRequest('/api/v1/me')).rejects.toBeInstanceOf(ApiError)
    expect(getSessionTokens()).toBeNull()
    expect(onExpired).toHaveBeenCalledTimes(1)
  })
})
