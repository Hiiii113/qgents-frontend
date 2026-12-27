import { z } from 'zod'

const ACCESS_TOKEN_KEY = 'qgents_access_token'
const REFRESH_TOKEN_KEY = 'qgents_refresh_token'
const REFRESH_LOCK_NAME = 'qgents-auth-refresh'

export interface SessionTokens {
  accessToken: string
  refreshToken: string
}

const refreshResponseSchema = z.object({
  data: z.object({
    accessToken: z.string().min(1),
    refreshToken: z.string().min(1).optional(),
  }),
})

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

export function getSessionEpoch(): number {
  return sessionEpoch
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

function revokeSupersededRefreshToken(refreshUrl: (path: string) => string, refreshToken: string) {
  void fetch(refreshUrl('/auth/logout'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken }),
  }).catch(() => {})
}

async function withCrossTabLock<T>(task: () => Promise<T>): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.locks?.request) {
    return navigator.locks.request(REFRESH_LOCK_NAME, { mode: 'exclusive' }, task)
  }
  return task()
}

async function performRefreshLocked(
  buildUrl: (path: string) => string,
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
    response = await fetch(buildUrl('/auth/refresh'), {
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
      revokeSupersededRefreshToken(buildUrl, nextTokens.refreshToken)
    }
    return current && sessionEpoch === initiatingEpoch ? current : null
  }

  writeRotatedTokens(nextTokens)
  return nextTokens
}

export async function refreshSessionAccessTokenWith(
  buildUrl: (path: string) => string,
): Promise<string | null> {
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

  const promise = withCrossTabLock(() =>
    performRefreshLocked(buildUrl, initiatingEpoch, tokens.refreshToken),
  ).finally(() => {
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
