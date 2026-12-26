import { beforeEach, describe, expect, it } from 'vitest'
import { captureReturnTarget, consumeReturnTarget, isSafeInternalRedirect } from './authRedirect'

describe('authRedirect', () => {
  beforeEach(() => {
    sessionStorage.clear()
  })

  it('rejects external, protocol-relative, and auth-loop redirect targets', () => {
    expect(isSafeInternalRedirect('https://evil.example/projects')).toBe(false)
    expect(isSafeInternalRedirect('//evil.example/projects')).toBe(false)
    expect(isSafeInternalRedirect('/login')).toBe(false)
    expect(isSafeInternalRedirect('/register?foo=1')).toBe(false)
    expect(isSafeInternalRedirect('/projects/p1/mcp')).toBe(true)
  })

  it('preserves deep link query params and restores OAuth callback hash only for matching route', () => {
    const returnTo = captureReturnTarget({
      pathname: '/projects/p1/mcp',
      searchStr: '?tab=all',
      hash: '#mcpState=st-1&mcpCode=cd-2',
    })
    expect(returnTo).toBe('/projects/p1/mcp?tab=all')

    // Hash is NOT exposed in the redirect string
    expect(returnTo).not.toContain('mcpCode')

    const restored = consumeReturnTarget(returnTo)
    expect(restored).toEqual({
      pathname: '/projects/p1/mcp',
      search: { tab: 'all' },
      hash: 'mcpState=st-1&mcpCode=cd-2',
    })

    // Consumed once
    expect(consumeReturnTarget(returnTo).hash).toBeUndefined()
  })

  it('does not attach stashed OAuth hash when redirecting to a different path', () => {
    captureReturnTarget({
      pathname: '/projects/p1/mcp',
      hash: '#mcpState=st-1&mcpCode=cd-2',
    })

    const target = consumeReturnTarget('/projects/p2/chat')
    expect(target).toEqual({
      pathname: '/projects/p2/chat',
      search: {},
      hash: undefined,
    })
  })
})
