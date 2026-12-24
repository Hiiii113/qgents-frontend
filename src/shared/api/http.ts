import { z } from 'zod'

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

interface RefreshFlight {
  epoch: number
  refreshToken: string
  promise: Promise<SessionTokens>
}

interface RetryContext {
  initiatingEpoch: number
  initiatingTokens: SessionTokens
}

const SESSION_STORAGE_KEY = 'qgents.session'
const REFRESH_PATH = '/api/v1/auth/refresh'
const LOGOUT_PATH = '/api/v1/auth/logout'

const refreshResponseSchema = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1),
  expires_in: z.number().int().positive(),
})

let onSessionExpiredListener: (() => void) | null = null
let refreshInFlight: RefreshFlight | null = null
let sessionEpoch = 0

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

export function getSessionEpoch(): number {
  return sessionEpoch
}

export function setSessionTokens(tokens: SessionTokens): void {
  sessionEpoch += 1
  writeSessionTokens(tokens)
}

export function clearSessionTokens(): void {
  sessionEpoch += 1
  removeSessionTokens()
}

export function setOnSessionExpired(listener: (() => void) | null): void {
  onSessionExpiredListener = listener
}

function writeSessionTokens(tokens: SessionTokens): void {
  if (typeof localStorage === 'undefined') return
  localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(tokens))
}

function removeSessionTokens(): void {
  if (typeof localStorage === 'undefined') return
  localStorage.removeItem(SESSION_STORAGE_KEY)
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

function isAbortError(error: unknown): boolean {
  return (
    (typeof DOMException !== 'undefined' &&
      error instanceof DOMException &&
      error.name === 'AbortError') ||
    (error instanceof Error && error.name === 'AbortError')
  )
}

function createAbortError(): Error {
  if (typeof DOMException !== 'undefined') {
    return new DOMException('The operation was aborted.', 'AbortError')
  }
  const error = new Error('The operation was aborted.')
  error.name = 'AbortError'
  return error
}

function raceWithAbort<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise
  if (signal.aborted) return Promise.reject(createAbortError())
  return new Promise<T>((resolve, reject) => {
    const handleAbort = () => {
      reject(createAbortError())
    }
    signal.addEventListener('abort', handleAbort, { once: true })
    promise.then(
      (value) => {
        signal.removeEventListener('abort', handleAbort)
        resolve(value)
      },
      (error: unknown) => {
        signal.removeEventListener('abort', handleAbort)
        reject(error)
      },
    )
  })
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
  } catch (error) {
    if (isAbortError(error)) throw error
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
  const parsed = refreshResponseSchema.safeParse(payload)
  if (!parsed.success) {
    throw new ApiError(500, 'invalid_response', '刷新会话响应无效')
  }
  return {
    accessToken: parsed.data.access_token,
    refreshToken: parsed.data.refresh_token,
  }
}

function revokeRotatedRefreshToken(refreshToken: string): void {
  try {
    void fetch(LOGOUT_PATH, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: refreshToken }),
    }).catch(() => {
      // Best-effort revocation of a token from a superseded session.
    })
  } catch {
    // Best-effort revocation must never mask the auth error.
  }
}

async function performRefresh(
  initiatingEpoch: number,
  initiatingRefreshToken: string,
): Promise<SessionTokens> {
  let response: Response
  try {
    response = await fetch(REFRESH_PATH, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: initiatingRefreshToken }),
    })
  } catch (error) {
    if (isAbortError(error)) throw error
    const message = error instanceof Error ? error.message : '刷新会话失败'
    throw new ApiError(0, 'network_error', message)
  }

  if (!response.ok) {
    const error = await parseApiError(response)
    if (error.status === 401) {
      const currentTokens = getSessionTokens()
      if (
        sessionEpoch === initiatingEpoch &&
        currentTokens !== null &&
        currentTokens.refreshToken === initiatingRefreshToken
      ) {
        clearSessionTokens()
        notifySessionExpired()
      }
    }
    throw error
  }

  let payload: unknown
  try {
    payload = await response.json()
  } catch (error) {
    if (isAbortError(error)) throw error
    throw new ApiError(500, 'invalid_response', '刷新会话响应无效')
  }

  const tokens = parseRefreshTokens(payload)
  const currentTokens = getSessionTokens()
  const stillCurrentSession =
    sessionEpoch === initiatingEpoch &&
    currentTokens !== null &&
    currentTokens.refreshToken === initiatingRefreshToken
  if (!stillCurrentSession) {
    revokeRotatedRefreshToken(tokens.refreshToken)
    throw new ApiError(401, 'session_changed', '会话已切换或已退出，请重新登录')
  }

  writeSessionTokens(tokens)
  return tokens
}

function refreshSession(
  initiatingEpoch: number,
  initiatingRefreshToken: string,
): Promise<SessionTokens> {
  if (
    refreshInFlight &&
    refreshInFlight.epoch === initiatingEpoch &&
    refreshInFlight.refreshToken === initiatingRefreshToken
  ) {
    return refreshInFlight.promise
  }
  let promise: Promise<SessionTokens>
  promise = performRefresh(initiatingEpoch, initiatingRefreshToken).finally(() => {
    if (refreshInFlight?.promise === promise) {
      refreshInFlight = null
    }
  })
  refreshInFlight = {
    epoch: initiatingEpoch,
    refreshToken: initiatingRefreshToken,
    promise,
  }
  return promise
}

export async function refreshSessionAccessToken(): Promise<string | null> {
  const tokens = getSessionTokens()
  if (!tokens) return null
  const initiatingEpoch = sessionEpoch
  try {
    const refreshed = await refreshSession(initiatingEpoch, tokens.refreshToken)
    if (sessionEpoch !== initiatingEpoch) return null
    return refreshed.accessToken
  } catch {
    return null
  }
}

async function request<T>(
  path: string,
  options: ApiRequestOptions,
  retryContext?: RetryContext,
): Promise<T> {
  const { method = 'GET', body, headers: inputHeaders, skipAuth = false, signal } = options
  const headers = new Headers(inputHeaders)

  const initiatingEpoch = retryContext?.initiatingEpoch ?? sessionEpoch
  const initiatingTokens = skipAuth ? null : (retryContext?.initiatingTokens ?? getSessionTokens())
  const requestTokens = skipAuth ? null : retryContext ? getSessionTokens() : initiatingTokens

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

  if (response.status === 401 && !skipAuth) {
    if (!initiatingTokens) {
      throw await parseApiError(response)
    }
    if (sessionEpoch !== initiatingEpoch) {
      throw await parseApiError(response)
    }
    if (retryContext) {
      const error = await parseApiError(response)
      clearSessionTokens()
      notifySessionExpired()
      throw error
    }

    const latestTokens = getSessionTokens()
    if (
      latestTokens &&
      (latestTokens.accessToken !== initiatingTokens.accessToken ||
        latestTokens.refreshToken !== initiatingTokens.refreshToken)
    ) {
      return request<T>(path, options, {
        initiatingEpoch,
        initiatingTokens,
      })
    }

    await raceWithAbort(refreshSession(initiatingEpoch, initiatingTokens.refreshToken), signal)
    if (sessionEpoch !== initiatingEpoch) {
      throw new ApiError(401, 'session_changed', '会话已切换或已退出，请重新登录')
    }
    return request<T>(path, options, {
      initiatingEpoch,
      initiatingTokens,
    })
  }

  if (!response.ok) {
    throw await parseApiError(response)
  }

  return parseResponse<T>(response)
}

export function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  return request<T>(path, options)
}
