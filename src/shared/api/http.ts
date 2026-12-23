export interface SessionTokens {
  accessToken: string
  refreshToken: string
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

export interface ApiRequestOptions {
  method?: string
  body?: unknown
  headers?: HeadersInit
  skipAuth?: boolean
  signal?: AbortSignal
}

const SESSION_STORAGE_KEY = 'qgents.session'
const REFRESH_PATH = '/api/v1/auth/refresh'

let onSessionExpiredListener: (() => void) | null = null
let refreshInFlight: Promise<SessionTokens> | null = null

export function getSessionTokens(): SessionTokens | null {
  if (typeof localStorage === 'undefined') return null
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed)) return null
    const accessToken = parsed.accessToken ?? parsed.access_token
    const refreshToken = parsed.refreshToken ?? parsed.refresh_token
    if (typeof accessToken !== 'string' || typeof refreshToken !== 'string') return null
    if (!accessToken || !refreshToken) return null
    return { accessToken, refreshToken }
  } catch {
    return null
  }
}

export function setSessionTokens(tokens: SessionTokens): void {
  if (typeof localStorage === 'undefined') return
  localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(tokens))
}

export function clearSessionTokens(): void {
  if (typeof localStorage === 'undefined') return
  localStorage.removeItem(SESSION_STORAGE_KEY)
}

export function setOnSessionExpired(listener: (() => void) | null): void {
  onSessionExpiredListener = listener
}

function notifySessionExpired(): void {
  if (!onSessionExpiredListener) return
  try {
    onSessionExpiredListener()
  } catch {
    // Listener failures must not mask the auth error.
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

async function parseApiError(response: Response): Promise<ApiError> {
  let code = `http_${response.status}`
  let message = response.statusText || '请求失败'

  try {
    const text = await response.text()
    if (text) {
      const payload: unknown = JSON.parse(text)
      if (isRecord(payload) && isRecord(payload.error)) {
        const detail = payload.error
        if (typeof detail.code === 'string' && detail.code) code = detail.code
        if (typeof detail.message === 'string' && detail.message) message = detail.message
      } else if (isRecord(payload) && typeof payload.message === 'string') {
        message = payload.message
      }
    }
  } catch {
    // Keep the fallback error details when the body is not JSON.
  }

  return new ApiError(response.status, code, message)
}

function serializeBody(body: unknown, headers: Headers): BodyInit | undefined {
  if (body === undefined || body === null) return undefined
  if (typeof body === 'string') return body
  if (body instanceof FormData || body instanceof URLSearchParams || body instanceof Blob) {
    return body
  }
  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  return JSON.stringify(body)
}

async function parseResponse<T>(response: Response): Promise<T> {
  if (response.status === 204 || response.status === 205) {
    return undefined as T
  }
  const text = await response.text()
  if (!text) return undefined as T
  try {
    return JSON.parse(text) as T
  } catch {
    return text as T
  }
}

function parseRefreshTokens(payload: unknown): SessionTokens {
  if (!isRecord(payload)) {
    throw new ApiError(500, 'invalid_response', '刷新会话响应无效')
  }
  const accessToken = payload.access_token
  const refreshToken = payload.refresh_token
  if (
    typeof accessToken !== 'string' ||
    !accessToken ||
    typeof refreshToken !== 'string' ||
    !refreshToken
  ) {
    throw new ApiError(500, 'invalid_response', '刷新会话响应无效')
  }
  return { accessToken, refreshToken }
}

async function performRefresh(refreshToken: string): Promise<SessionTokens> {
  try {
    const response = await fetch(REFRESH_PATH, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: refreshToken }),
    })
    if (!response.ok) {
      throw await parseApiError(response)
    }
    const payload: unknown = await response.json()
    const tokens = parseRefreshTokens(payload)
    setSessionTokens(tokens)
    return tokens
  } catch (error) {
    clearSessionTokens()
    notifySessionExpired()
    if (error instanceof ApiError) throw error
    const message = error instanceof Error ? error.message : '刷新会话失败'
    throw new ApiError(401, 'refresh_failed', message)
  }
}

function refreshSession(refreshToken: string): Promise<SessionTokens> {
  if (!refreshInFlight) {
    refreshInFlight = performRefresh(refreshToken).finally(() => {
      refreshInFlight = null
    })
  }
  return refreshInFlight
}

async function request<T>(path: string, options: ApiRequestOptions, isRetry: boolean): Promise<T> {
  const { method = 'GET', body, headers: inputHeaders, skipAuth = false, signal } = options
  const headers = new Headers(inputHeaders)
  const requestTokens = skipAuth ? null : getSessionTokens()

  if (requestTokens && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${requestTokens.accessToken}`)
  }

  const requestBody = serializeBody(body, headers)
  const response = await fetch(path, {
    method,
    headers,
    body: requestBody,
    signal,
  })

  if (response.status === 401 && !skipAuth && !isRetry) {
    const latestTokens = getSessionTokens()
    const alreadyRefreshed =
      requestTokens && latestTokens && latestTokens.accessToken !== requestTokens.accessToken
    if (alreadyRefreshed) {
      return request<T>(path, options, true)
    }
    const refreshToken = latestTokens?.refreshToken ?? requestTokens?.refreshToken
    if (refreshToken) {
      await refreshSession(refreshToken)
      return request<T>(path, options, true)
    }
  }

  if (!response.ok) {
    throw await parseApiError(response)
  }

  return parseResponse<T>(response)
}

export function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  return request<T>(path, options, false)
}
