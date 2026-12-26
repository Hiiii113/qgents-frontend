const PENDING_HASH_KEY = 'qgents_post_login_hash'

const AUTH_PATHS = new Set(['/login', '/register', '/forgot-password'])

export function isSafeInternalRedirect(target?: string | null): target is string {
  if (!target?.startsWith('/') || target.startsWith('//')) return false
  try {
    const url = new URL(target, 'http://qgents.local')
    if (url.origin !== 'http://qgents.local') return false
    return !AUTH_PATHS.has(url.pathname)
  } catch {
    return false
  }
}

export function captureReturnTarget(location: {
  pathname: string
  searchStr?: string
  hash?: string
}): string | undefined {
  const path = `${location.pathname}${location.searchStr ?? ''}`
  if (!isSafeInternalRedirect(path)) return undefined
  if (location.hash) {
    try {
      const normalizedHash = location.hash.startsWith('#') ? location.hash : `#${location.hash}`
      sessionStorage.setItem(PENDING_HASH_KEY, JSON.stringify({ path, hash: normalizedHash }))
    } catch {
      // ignore storage errors
    }
  }
  return path
}

export function consumeReturnTarget(redirectParam?: string | null): {
  pathname: string
  search: Record<string, string>
  hash?: string
} {
  let pendingHash: string | undefined
  try {
    const raw = sessionStorage.getItem(PENDING_HASH_KEY)
    sessionStorage.removeItem(PENDING_HASH_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as { path?: string; hash?: string }
      if (parsed.path && parsed.hash && parsed.path === redirectParam) {
        pendingHash = parsed.hash.replace(/^#/, '')
      }
    }
  } catch {
    // ignore storage errors
  }

  const target = isSafeInternalRedirect(redirectParam) ? redirectParam : '/projects'
  const url = new URL(target, 'http://qgents.local')
  const search: Record<string, string> = {}
  url.searchParams.forEach((value, key) => {
    search[key] = value
  })
  return {
    pathname: url.pathname,
    search,
    hash: pendingHash,
  }
}
