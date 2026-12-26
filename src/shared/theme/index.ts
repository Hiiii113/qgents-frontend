import { useCallback, useEffect, useSyncExternalStore } from 'react'

export type ThemeMode = 'light' | 'dark' | 'system'
export type ResolvedTheme = 'light' | 'dark'

const STORAGE_KEY = 'qgents.theme'

function readStoredMode(): ThemeMode {
  if (typeof window === 'undefined') return 'system'
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw === 'light' || raw === 'dark' || raw === 'system') return raw
  } catch {
    // ignore storage errors
  }
  return 'system'
}

function getSystemTheme(): ResolvedTheme {
  if (typeof window === 'undefined' || !window.matchMedia) return 'light'
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function resolveTheme(mode: ThemeMode): ResolvedTheme {
  return mode === 'system' ? getSystemTheme() : mode
}

let currentMode: ThemeMode = readStoredMode()
let currentResolved: ResolvedTheme = resolveTheme(currentMode)
const listeners = new Set<() => void>()

function applyDomTheme(resolved: ResolvedTheme) {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  root.classList.toggle('dark', resolved === 'dark')
  root.style.colorScheme = resolved
}

function notify() {
  for (const listener of listeners) listener()
}

export function setThemeMode(mode: ThemeMode) {
  currentMode = mode
  currentResolved = resolveTheme(mode)
  try {
    window.localStorage.setItem(STORAGE_KEY, mode)
  } catch {
    // ignore storage errors
  }
  applyDomTheme(currentResolved)
  notify()
}

function handleMediaChange() {
  if (currentMode === 'system') {
    currentResolved = getSystemTheme()
    applyDomTheme(currentResolved)
    notify()
  }
}

function handleStorageChange(event: StorageEvent) {
  if (event.key === STORAGE_KEY) {
    currentMode = readStoredMode()
    currentResolved = resolveTheme(currentMode)
    applyDomTheme(currentResolved)
    notify()
  }
}

if (typeof window !== 'undefined') {
  applyDomTheme(currentResolved)
}

let activeMq: MediaQueryList | null = null

function subscribe(callback: () => void) {
  const isFirst = listeners.size === 0
  listeners.add(callback)
  if (isFirst && typeof window !== 'undefined') {
    activeMq = window.matchMedia?.('(prefers-color-scheme: dark)') ?? null
    activeMq?.addEventListener?.('change', handleMediaChange)
    window.addEventListener('storage', handleStorageChange)
  }
  return () => {
    listeners.delete(callback)
    if (listeners.size === 0 && typeof window !== 'undefined') {
      activeMq?.removeEventListener?.('change', handleMediaChange)
      activeMq = null
      window.removeEventListener('storage', handleStorageChange)
    }
  }
}

export function useTheme() {
  const mode = useSyncExternalStore(
    subscribe,
    () => currentMode,
    () => 'system' as ThemeMode,
  )
  const resolved = useSyncExternalStore(
    subscribe,
    () => currentResolved,
    () => 'light' as ResolvedTheme,
  )

  useEffect(() => {
    applyDomTheme(resolved)
  }, [resolved])

  const setMode = useCallback((next: ThemeMode) => {
    setThemeMode(next)
  }, [])

  const toggle = useCallback(() => {
    setThemeMode(currentResolved === 'dark' ? 'light' : 'dark')
  }, [])

  return { mode, resolved, setMode, toggle }
}
