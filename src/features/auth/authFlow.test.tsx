import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '@/app/App'
import { clearSessionTokens, getSessionTokens, setSessionTokens } from '@/shared/api/http'

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

const sampleUser = {
  id: '11111111-1111-1111-1111-111111111111',
  email: 'alice@example.com',
  display_name: 'Alice',
  created_at: '2026-12-23T00:00:00Z',
}

describe('Auth portal, route guard, and profile display name update', () => {
  const fetchMock = vi.fn<typeof fetch>()

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock)
    fetchMock.mockReset()
    clearSessionTokens()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('redirects unauthenticated visitors from /projects to /login and logs in', async () => {
    const user = userEvent.setup()
    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input)
      if (url === '/api/v1/auth/login' && init?.method === 'POST') {
        const payload = JSON.parse(String(init.body)) as { email: string; password: string }
        expect(payload).toEqual({ email: 'alice@example.com', password: 'password123' })
        return jsonResponse({
          user: sampleUser,
          access_token: 'acc-1',
          refresh_token: 'ref-1',
          expires_in: 900,
        })
      }
      if (url === '/api/v1/me') {
        return jsonResponse(sampleUser)
      }
      if (url === '/api/v1/projects') {
        return jsonResponse({ projects: [] })
      }
      return jsonResponse({ error: { code: 'not_found', message: 'not found' } }, 404)
    })

    window.history.pushState({}, '', '/projects')
    render(<App />)

    await screen.findByRole('heading', { name: /登录/i })

    await user.type(screen.getByLabelText(/邮箱/i), 'alice@example.com')
    await user.type(screen.getByLabelText(/密码/i), 'password123')
    await user.click(screen.getByRole('button', { name: /登录/i }))

    await waitFor(() => {
      expect(getSessionTokens()).toEqual({ accessToken: 'acc-1', refreshToken: 'ref-1' })
      expect(window.location.pathname).toBe('/projects')
    })
  })

  it('registers a new account on /register and enters workspace', async () => {
    const user = userEvent.setup()
    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input)
      if (url === '/api/v1/auth/register' && init?.method === 'POST') {
        const payload = JSON.parse(String(init.body)) as {
          email: string
          password: string
          display_name: string
        }
        expect(payload).toEqual({
          email: 'bob@example.com',
          password: 'password123',
          display_name: 'Bob',
        })
        return jsonResponse(
          {
            user: { ...sampleUser, email: 'bob@example.com', display_name: 'Bob' },
            access_token: 'acc-bob',
            refresh_token: 'ref-bob',
            expires_in: 900,
          },
          201,
        )
      }
      if (url === '/api/v1/me') {
        return jsonResponse({ ...sampleUser, email: 'bob@example.com', display_name: 'Bob' })
      }
      if (url === '/api/v1/projects') {
        return jsonResponse({ projects: [] })
      }
      return jsonResponse({ error: { code: 'not_found', message: 'not found' } }, 404)
    })

    window.history.pushState({}, '', '/register')
    render(<App />)

    await screen.findByRole('heading', { name: /注册/i })
    await user.type(screen.getByLabelText(/昵称/i), 'Bob')
    await user.type(screen.getByLabelText(/邮箱/i), 'bob@example.com')
    await user.type(screen.getByLabelText(/密码/i), 'password123')
    await user.click(screen.getByRole('button', { name: /注册/i }))

    await waitFor(() => {
      expect(getSessionTokens()).toEqual({ accessToken: 'acc-bob', refreshToken: 'ref-bob' })
      expect(window.location.pathname).toBe('/projects')
    })
  })

  it('updates display name via PATCH /api/v1/me and logs out via POST /api/v1/auth/logout', async () => {
    const user = userEvent.setup()
    setSessionTokens({ accessToken: 'acc-1', refreshToken: 'ref-1' })

    let currentUser = { ...sampleUser }
    let loggedOutRefresh = ''

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input)
      if (url === '/api/v1/me' && (!init?.method || init.method === 'GET')) {
        return jsonResponse(currentUser)
      }
      if (url === '/api/v1/me' && init?.method === 'PATCH') {
        const body = JSON.parse(String(init.body)) as { display_name: string }
        currentUser = { ...currentUser, display_name: body.display_name }
        return jsonResponse(currentUser)
      }
      if (url === '/api/v1/auth/logout' && init?.method === 'POST') {
        const body = JSON.parse(String(init.body)) as { refresh_token: string }
        loggedOutRefresh = body.refresh_token
        return new Response(null, { status: 204 })
      }
      if (url === '/api/v1/projects') {
        return jsonResponse({ projects: [] })
      }
      return jsonResponse({ error: { code: 'not_found', message: 'not found' } }, 404)
    })

    window.history.pushState({}, '', '/settings')
    render(<App />)

    const nameInput = await screen.findByLabelText(/昵称/i)
    await user.clear(nameInput)
    await user.type(nameInput, 'Alice Ren')
    await user.click(screen.getByRole('button', { name: /保存/i }))

    await waitFor(() => {
      expect(currentUser.display_name).toBe('Alice Ren')
    })

    await user.click(screen.getByRole('button', { name: /退出登录/i }))

    await waitFor(() => {
      expect(loggedOutRefresh).toBe('ref-1')
      expect(getSessionTokens()).toBeNull()
      expect(window.location.pathname).toBe('/login')
    })
  })
})
