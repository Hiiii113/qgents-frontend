import { z } from 'zod'

const ACCESS_TOKEN_KEY = 'qgents_access_token'
const REFRESH_TOKEN_KEY = 'qgents_refresh_token'
const REFRESH_LOCK_NAME = 'qgents-auth-refresh'
const REFRESH_LOCK_KEY = 'qgents_auth_refresh_lock'
const REFRESH_LOCK_TTL_MS = 10_000

export interface SessionTokens {
  accessToken: string
  refreshToken: string
}

export interface PageMeta {
  nextCursor: string | null
  hasMore: boolean
}

export interface PagedResult<T> {
  data: T[]
  page: PageMeta
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  headers?: HeadersInit
  skipAuth?: boolean
  signal?: AbortSignal
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly requestId?: string

  constructor(status: number, code: string, message: string, requestId?: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.requestId = requestId
  }
}

const errorEnvelopeSchema = z.object({
  error: z
    .object({
      code: z.string().optional(),
      message: z.string().optional(),
    })
    .optional(),
  requestId: z.string().optional(),
})

const pageMetaSchema = z.object({
  nextCursor: z.string().nullable().optional().default(null),
  hasMore: z.boolean().optional().default(false),
})

const refreshResponseSchema = z.object({
  data: z.object({
    accessToken: z.string().min(1),
    refreshToken: z.string().min(1).optional(),
  }),
})

export function getApiBaseUrl(): string {
  const configured = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '/api/v1'
  return configured.trim().replace(/\/+$/, '') || '/api/v1'
}

export function buildApiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path
  const base = getApiBaseUrl()
  if (path.startsWith(`${base}/`) || path === base) return path
  return `${base}${path.startsWith('/') ? path : `/${path}`}`
}

export function withQuery(
  path: string,
  params: Record<string, string | number | boolean | null | undefined>,
): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      search.set(key, String(value))
    }
  }
  const qs = search.toString()
  if (!qs) return path
  return `${path}${path.includes('?') ? '&' : '?'}${qs}`
}

let sessionEpoch = 0
let onSessionExpired: (() => void) | null = null
let refreshInFlight: {
  epoch: number
  refreshToken: string
  promise: Promise<SessionTokens | null>
} | null = null
let storageListenerInstalled = false

function ensureStorageListener(): void {
  if (storageListenerInstalled || typeof window === 'undefined') return
  storageListenerInstalled = true
  window.addEventListener('storage', (event) => {
    if (event.key !== ACCESS_TOKEN_KEY && event.key !== REFRESH_TOKEN_KEY) return
    if (event.newValue === null && !getSessionTokens()) {
      sessionEpoch += 1
      onSessionExpired?.()
    }
  })
}

export function setOnSessionExpired(handler: (() => void) | null): void {
  onSessionExpired = handler
  ensureStorageListener()
}

export function getSessionTokens(): SessionTokens | null {
  try {
    const accessToken = localStorage.getItem(ACCESS_TOKEN_KEY)
    const refreshToken = localStorage.getItem(REFRESH_TOKEN_KEY)
    if (!accessToken || !refreshToken) return null
    return { accessToken, refreshToken }
  } catch {
    return null
  }
}

export function setSessionTokens(tokens: SessionTokens): void {
  sessionEpoch += 1
  localStorage.setItem(ACCESS_TOKEN_KEY, tokens.accessToken)
  localStorage.setItem(REFRESH_TOKEN_KEY, tokens.refreshToken)
}

export function clearSessionTokens(): void {
  sessionEpoch += 1
  localStorage.removeItem(ACCESS_TOKEN_KEY)
  localStorage.removeItem(REFRESH_TOKEN_KEY)
}

function writeRotatedTokens(tokens: SessionTokens): void {
  localStorage.setItem(ACCESS_TOKEN_KEY, tokens.accessToken)
  localStorage.setItem(REFRESH_TOKEN_KEY, tokens.refreshToken)
}

async function parseError(response: Response): Promise<ApiError> {
  const fallback = `请求失败 (${response.status})`
  let raw = ''
  try {
    raw = await response.text()
  } catch {
    return new ApiError(response.status, 'http_error', fallback)
  }
  if (!raw) return new ApiError(response.status, 'http_error', fallback)

  try {
    const parsed = errorEnvelopeSchema.safeParse(JSON.parse(raw))
    if (parsed.success && parsed.data.error) {
      return new ApiError(
        response.status,
        parsed.data.error.code ?? 'api_error',
        parsed.data.error.message || fallback,
        parsed.data.requestId,
      )
    }
  } catch {
    // non-JSON response
  }
  return new ApiError(response.status, 'http_error', raw.slice(0, 200) || fallback)
}

function revokeSupersededRefreshToken(refreshToken: string): void {
  void fetch(buildApiUrl('/auth/logout'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken }),
  }).catch(() => {})
}

async function withCrossTabRefreshLock<T>(task: () => Promise<T>): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.locks?.request) {
    return navigator.locks.request(REFRESH_LOCK_NAME, { mode: 'exclusive' }, task)
  }

  const ownerId = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  const deadline = Date.now() + REFRESH_LOCK_TTL_MS
  let acquired = false

  while (Date.now() < deadline) {
    try {
      const raw = localStorage.getItem(REFRESH_LOCK_KEY)
      const existing = raw ? (JSON.parse(raw) as { owner?: string; expiresAt?: number }) : null
      if (!existing?.expiresAt || existing.expiresAt <= Date.now()) {
        localStorage.setItem(
          REFRESH_LOCK_KEY,
          JSON.stringify({ owner: ownerId, expiresAt: Date.now() + REFRESH_LOCK_TTL_MS }),
        )
        const confirmed = localStorage.getItem(REFRESH_LOCK_KEY)
        if (confirmed?.includes(ownerId)) {
          acquired = true
          break
        }
      }
    } catch {
      break
    }
    await new Promise((resolve) => setTimeout(resolve, 40))
  }

  try {
    return await task()
  } finally {
    if (acquired) {
      try {
        const raw = localStorage.getItem(REFRESH_LOCK_KEY)
        if (raw?.includes(ownerId)) {
          localStorage.removeItem(REFRESH_LOCK_KEY)
        }
      } catch {
        // ignore storage cleanup errors
      }
    }
  }
}

async function performRefreshLocked(
  initiatingEpoch: number,
  initiatingRefreshToken: string,
): Promise<SessionTokens | null> {
  const latestBeforeRequest = getSessionTokens()
  if (sessionEpoch !== initiatingEpoch || !latestBeforeRequest) {
    return null
  }
  if (latestBeforeRequest.refreshToken !== initiatingRefreshToken) {
    return latestBeforeRequest
  }

  let response: Response
  try {
    response = await fetch(buildApiUrl('/auth/refresh'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: initiatingRefreshToken }),
    })
  } catch {
    return null
  }

  if (!response.ok) {
    if (response.status === 401) {
      const latestAfterFailure = getSessionTokens()
      if (
        latestAfterFailure &&
        latestAfterFailure.refreshToken !== initiatingRefreshToken &&
        sessionEpoch === initiatingEpoch
      ) {
        return latestAfterFailure
      }
      if (
        sessionEpoch === initiatingEpoch &&
        latestAfterFailure?.refreshToken === initiatingRefreshToken
      ) {
        clearSessionTokens()
        onSessionExpired?.()
      }
    }
    return null
  }

  let json: unknown
  try {
    json = await response.json()
  } catch {
    return null
  }

  const parsed = refreshResponseSchema.safeParse(json)
  if (!parsed.success) return null

  const nextTokens: SessionTokens = {
    accessToken: parsed.data.data.accessToken,
    refreshToken: parsed.data.data.refreshToken ?? initiatingRefreshToken,
  }

  const current = getSessionTokens()
  if (
    sessionEpoch !== initiatingEpoch ||
    !current ||
    current.refreshToken !== initiatingRefreshToken
  ) {
    if (nextTokens.refreshToken !== initiatingRefreshToken) {
      revokeSupersededRefreshToken(nextTokens.refreshToken)
    }
    return current && sessionEpoch === initiatingEpoch ? current : null
  }

  writeRotatedTokens(nextTokens)
  return nextTokens
}

async function performRefresh(
  initiatingEpoch: number,
  initiatingRefreshToken: string,
): Promise<SessionTokens | null> {
  return withCrossTabRefreshLock(() =>
    performRefreshLocked(initiatingEpoch, initiatingRefreshToken),
  )
}

export async function refreshSessionAccessToken(): Promise<string | null> {
  const tokens = getSessionTokens()
  if (!tokens) return null
  const initiatingEpoch = sessionEpoch

  if (
    refreshInFlight &&
    refreshInFlight.epoch === initiatingEpoch &&
    refreshInFlight.refreshToken === tokens.refreshToken
  ) {
    const res = await refreshInFlight.promise
    return res?.accessToken ?? null
  }

  const promise = performRefresh(initiatingEpoch, tokens.refreshToken).finally(() => {
    if (refreshInFlight?.promise === promise) {
      refreshInFlight = null
    }
  })

  refreshInFlight = {
    epoch: initiatingEpoch,
    refreshToken: tokens.refreshToken,
    promise,
  }

  const result = await promise
  return result?.accessToken ?? null
}

async function rawFetch(
  path: string,
  options: ApiRequestOptions,
  retrying = false,
): Promise<{ status: number; json: unknown }> {
  const { method = 'GET', body, headers: inputHeaders, skipAuth = false, signal } = options
  const headers = new Headers(inputHeaders)
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData

  if (!isFormData && body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const initiatingEpoch = sessionEpoch
  if (!skipAuth && !headers.has('Authorization')) {
    const tokens = getSessionTokens()
    if (tokens?.accessToken) {
      headers.set('Authorization', `Bearer ${tokens.accessToken}`)
    }
  }

  let response: Response
  try {
    response = await fetch(buildApiUrl(path), {
      method,
      headers,
      body: isFormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    const msg = error instanceof Error ? error.message : '网络连接失败'
    throw new ApiError(0, 'network_error', msg)
  }

  if (response.status === 401 && !skipAuth && !retrying) {
    if (sessionEpoch !== initiatingEpoch) {
      throw await parseError(response)
    }
    const nextToken = await refreshSessionAccessToken()
    if (nextToken && sessionEpoch === initiatingEpoch) {
      return rawFetch(path, options, true)
    }
    throw await parseError(response)
  }

  if (!response.ok) {
    throw await parseError(response)
  }

  if (response.status === 204) {
    return { status: 204, json: undefined }
  }

  const text = await response.text()
  if (!text) return { status: response.status, json: undefined }

  try {
    return { status: response.status, json: JSON.parse(text) }
  } catch {
    throw new ApiError(response.status, 'invalid_json', '服务端返回了无效的 JSON 响应')
  }
}

export async function apiRequest<T>(
  path: string,
  schema: z.ZodType<T>,
  options: ApiRequestOptions = {},
): Promise<T> {
  const { json } = await rawFetch(path, options)
  const unwrapped =
    json && typeof json === 'object' && 'data' in json
      ? (json as Record<string, unknown>).data
      : json
  return schema.parse(unwrapped)
}

export async function apiRequestVoid(path: string, options: ApiRequestOptions = {}): Promise<void> {
  await rawFetch(path, options)
}

export async function apiRequestPage<T>(
  path: string,
  itemSchema: z.ZodType<T>,
  options: ApiRequestOptions = {},
): Promise<PagedResult<T>> {
  const { json } = await rawFetch(path, options)
  const record = (json && typeof json === 'object' ? json : {}) as Record<string, unknown>
  const items = z.array(itemSchema).parse(record.data ?? [])
  const page = pageMetaSchema.parse(record.page ?? {})
  return { data: items, page }
}

export async function apiRequestAllPages<T>(
  path: string,
  itemSchema: z.ZodType<T>,
  options: ApiRequestOptions = {},
): Promise<T[]> {
  const all: T[] = []
  let cursor: string | undefined

  for (let i = 0; i < 50; i += 1) {
    const result = await apiRequestPage(
      withQuery(path, { cursor, limit: 100 }),
      itemSchema,
      options,
    )
    all.push(...result.data)
    if (!result.page.hasMore || !result.page.nextCursor || result.page.nextCursor === cursor) {
      break
    }
    cursor = result.page.nextCursor
  }
  return all
}

export function getErrorMessage(error: unknown, fallback = '操作失败，请稍后重试'): string {
  if (error instanceof ApiError) return error.message || fallback
  if (error instanceof z.ZodError) return '数据格式异常，请稍后重试'
  if (error instanceof Error && error.message) return error.message
  return fallback
}
