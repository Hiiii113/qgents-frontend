import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import {
  type ApiError,
  apiRequest,
  apiRequestAllPages,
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

describe('HTTP client', () => {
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

  it('unwraps data envelope, injects Bearer token, and parses ApiError', async () => {
    setSessionTokens({ accessToken: 'atk-1', refreshToken: 'rtk-1' })

    fetchMock.mockResolvedValueOnce(jsonResponse({ data: { id: 'p1', name: 'Alpha' } }))
    const res = await apiRequest('/projects/p1', z.object({ id: z.string(), name: z.string() }))
    expect(res).toEqual({ id: 'p1', name: 'Alpha' })
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/projects/p1',
      expect.objectContaining({
        headers: expect.any(Headers),
      }),
    )

    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        { error: { code: 'FORBIDDEN', message: '无权限访问' }, requestId: 'req-1' },
        403,
      ),
    )
    await expect(apiRequest('/projects/p2', z.unknown())).rejects.toMatchObject({
      name: 'ApiError',
      status: 403,
      code: 'FORBIDDEN',
      message: '无权限访问',
    } satisfies Partial<ApiError>)
  })

  it('deduplicates concurrent 401 refreshes and retries failed requests', async () => {
    setSessionTokens({ accessToken: 'expired', refreshToken: 'rtk-old' })

    let refreshCount = 0
    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input)
      if (url === '/api/v1/auth/refresh') {
        refreshCount += 1
        return jsonResponse({ data: { accessToken: 'atk-new', refreshToken: 'rtk-new' } })
      }
      const authHeader = new Headers(init?.headers).get('Authorization')
      if (authHeader === 'Bearer expired') {
        return jsonResponse({ error: { code: 'UNAUTHORIZED', message: 'expired' } }, 401)
      }
      return jsonResponse({ data: { ok: url } })
    })

    const schema = z.object({ ok: z.string() })
    const [a, b] = await Promise.all([
      apiRequest('/projects/1', schema),
      apiRequest('/projects/2', schema),
    ])

    expect(refreshCount).toBe(1)
    expect(a.ok).toBe('/api/v1/projects/1')
    expect(b.ok).toBe('/api/v1/projects/2')
    expect(getSessionTokens()).toEqual({ accessToken: 'atk-new', refreshToken: 'rtk-new' })
  })

  it('reuses tokens already rotated by another tab without clearing session on stale 401', async () => {
    setSessionTokens({ accessToken: 'expired', refreshToken: 'rtk-old' })
    const onExpired = vi.fn()
    setOnSessionExpired(onExpired)

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input)
      if (url === '/api/v1/auth/refresh') {
        // Simulate another tab rotating tokens in localStorage while this tab's refresh was in flight
        localStorage.setItem('qgents_access_token', 'atk-other-tab')
        localStorage.setItem('qgents_refresh_token', 'rtk-other-tab')
        return jsonResponse({ error: { code: 'UNAUTHORIZED', message: 'reused' } }, 401)
      }
      const authHeader = new Headers(init?.headers).get('Authorization')
      if (authHeader === 'Bearer expired') {
        return jsonResponse({ error: { code: 'UNAUTHORIZED', message: 'expired' } }, 401)
      }
      return jsonResponse({ data: { ok: authHeader } })
    })

    const res = await apiRequest('/projects/1', z.object({ ok: z.string() }))
    expect(res.ok).toBe('Bearer atk-other-tab')
    expect(onExpired).not.toHaveBeenCalled()
    expect(getSessionTokens()).toEqual({
      accessToken: 'atk-other-tab',
      refreshToken: 'rtk-other-tab',
    })
  })

  it('fetches all cursor pages via apiRequestAllPages', async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({
          data: [{ id: '1' }, { id: '2' }],
          page: { nextCursor: 'c2', hasMore: true },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          data: [{ id: '3' }],
          page: { nextCursor: null, hasMore: false },
        }),
      )

    const items = await apiRequestAllPages('/projects', z.object({ id: z.string() }))
    expect(items).toEqual([{ id: '1' }, { id: '2' }, { id: '3' }])
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})
