import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '@/app/App'
import { clearSessionTokens, setSessionTokens } from '@/shared/api/http'

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

const alice = {
  id: '11111111-1111-1111-1111-111111111111',
  email: 'alice@example.com',
  display_name: 'Alice',
  created_at: '2026-12-23T00:00:00Z',
}

const proj1 = {
  id: '22222222-2222-2222-2222-222222222222',
  name: 'Qgents Core',
  description: 'Go rewrite project',
  role: 'PROJECT_ADMIN',
  default_agent_id: '33333333-3333-3333-3333-333333333333',
  default_topic_id: '44444444-4444-4444-4444-444444444444',
  created_at: '2026-12-23T00:00:00Z',
  updated_at: '2026-12-23T00:00:00Z',
}

describe('Slice 2: Projects, Members, Agents, and Three-Tier Memory viewer', () => {
  const fetchMock = vi.fn<typeof fetch>()

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock)
    fetchMock.mockReset()
    clearSessionTokens()
    setSessionTokens({ accessToken: 'acc-1', refreshToken: 'ref-1' })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('creates a project from /projects and enters its workspace', async () => {
    const user = userEvent.setup()
    const createdProjects = [proj1]
    const createdProj2 = {
      ...proj1,
      id: '22222222-2222-2222-2222-222222222299',
      name: 'Alpha Lab',
      description: 'New workspace',
    }

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      if (url === '/api/v1/me') return jsonResponse(alice)
      if (url === '/api/v1/projects' && method === 'GET') {
        return jsonResponse({ projects: createdProjects })
      }
      if (url === '/api/v1/projects' && method === 'POST') {
        const body = JSON.parse(String(init?.body)) as { name: string; description: string }
        expect(body.name).toBe('Alpha Lab')
        expect(body.description).toBe('New workspace')
        createdProjects.push(createdProj2)
        return jsonResponse(createdProj2, 201)
      }
      if (url === `/api/v1/projects/${createdProj2.id}`) {
        return jsonResponse(createdProj2)
      }
      if (url.endsWith('/topics')) return jsonResponse({ topics: [] })
      if (url.endsWith('/dms')) return jsonResponse({ dms: [] })
      return jsonResponse({ error: { code: 'not_found', message: 'not found' } }, 404)
    })

    window.history.pushState({}, '', '/projects')
    render(<App />)

    await screen.findByText('Qgents Core')
    await user.click(screen.getByRole('button', { name: /新建项目/i }))
    await user.type(screen.getByLabelText(/项目名称/i), 'Alpha Lab')
    await user.type(screen.getByLabelText(/项目简介/i), 'New workspace')
    await user.click(screen.getByRole('button', { name: /创建/i }))

    await waitFor(() => {
      expect(window.location.pathname).toBe(`/projects/${createdProj2.id}/chat`)
    })
  })

  it('manages project settings and members (update, add by email, change role, remove, delete)', async () => {
    const user = userEvent.setup()
    let currentProj = { ...proj1 }
    const bobId = '55555555-5555-5555-5555-555555555555'
    let members = [
      {
        user_id: alice.id,
        email: alice.email,
        display_name: alice.display_name,
        role: 'PROJECT_ADMIN',
        joined_at: '2026-12-23T00:00:00Z',
      },
    ]
    let deleted = false

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      if (url === '/api/v1/me') return jsonResponse(alice)
      if (url === '/api/v1/projects' && method === 'GET') {
        return jsonResponse({ projects: deleted ? [] : [currentProj] })
      }
      if (url === `/api/v1/projects/${proj1.id}` && method === 'GET') {
        return jsonResponse(currentProj)
      }
      if (url === `/api/v1/projects/${proj1.id}` && method === 'PATCH') {
        const body = JSON.parse(String(init?.body)) as { name: string; description: string }
        currentProj = { ...currentProj, name: body.name, description: body.description }
        return jsonResponse(currentProj)
      }
      if (url === `/api/v1/projects/${proj1.id}` && method === 'DELETE') {
        deleted = true
        return new Response(null, { status: 204 })
      }
      if (url === `/api/v1/projects/${proj1.id}/members` && method === 'GET') {
        return jsonResponse({ members })
      }
      if (url === `/api/v1/projects/${proj1.id}/members` && method === 'POST') {
        const body = JSON.parse(String(init?.body)) as { email: string }
        expect(body.email).toBe('bob@example.com')
        const added = {
          user_id: bobId,
          email: 'bob@example.com',
          display_name: 'Bob',
          role: 'MEMBER',
          joined_at: '2026-12-23T01:00:00Z',
        }
        members = [...members, added]
        return jsonResponse(added, 201)
      }
      if (url === `/api/v1/projects/${proj1.id}/members/${bobId}` && method === 'PATCH') {
        const body = JSON.parse(String(init?.body)) as { role: string }
        members = members.map((m) => (m.user_id === bobId ? { ...m, role: body.role } : m))
        return jsonResponse(members.find((m) => m.user_id === bobId))
      }
      if (url === `/api/v1/projects/${proj1.id}/members/${bobId}` && method === 'DELETE') {
        members = members.filter((m) => m.user_id !== bobId)
        return new Response(null, { status: 204 })
      }
      return jsonResponse({ error: { code: 'not_found', message: 'not found' } }, 404)
    })

    window.history.pushState({}, '', `/projects/${proj1.id}/settings`)
    render(<App />)

    const nameInput = await screen.findByLabelText(/项目名称/i)
    await user.clear(nameInput)
    await user.type(nameInput, 'Qgents Renamed')
    await user.click(screen.getByRole('button', { name: /保存设置/i }))

    await waitFor(() => {
      expect(currentProj.name).toBe('Qgents Renamed')
    })

    await user.type(screen.getByLabelText(/成员邮箱/i), 'bob@example.com')
    await user.click(screen.getByRole('button', { name: /添加成员/i }))

    await screen.findByText('Bob')

    await user.click(screen.getByRole('button', { name: /设为管理员/i }))
    await waitFor(() => {
      expect(members.find((m) => m.user_id === bobId)?.role).toBe('PROJECT_ADMIN')
    })

    await user.click(screen.getByRole('button', { name: /移除/i }))
    await waitFor(() => {
      expect(members.some((m) => m.user_id === bobId)).toBe(false)
    })

    await user.click(screen.getByRole('button', { name: /删除项目/i }))
    await user.click(screen.getByRole('button', { name: /确认删除/i }))
    await waitFor(() => {
      expect(deleted).toBe(true)
      expect(window.location.pathname).toBe('/projects')
    })
  })

  it('displays project agents and renders project and topic memory documents', async () => {
    const user = userEvent.setup()

    fetchMock.mockImplementation(async (input) => {
      const url = String(input)
      if (url === '/api/v1/me') return jsonResponse(alice)
      if (url === '/api/v1/projects') return jsonResponse({ projects: [proj1] })
      if (url === `/api/v1/projects/${proj1.id}`) return jsonResponse(proj1)
      if (url === `/api/v1/projects/${proj1.id}/agents`) {
        return jsonResponse({
          agents: [
            {
              id: proj1.default_agent_id,
              project_id: proj1.id,
              name: 'Qgent',
              system_prompt: 'Default coding collaborator.',
              is_default: true,
              created_at: '2026-12-23T00:00:00Z',
            },
          ],
        })
      }
      if (url === `/api/v1/projects/${proj1.id}/topics`) {
        return jsonResponse({
          topics: [
            {
              id: proj1.default_topic_id,
              project_id: proj1.id,
              name: 'General',
              is_default: true,
              is_restricted: false,
              pinned: false,
              last_read_seq: 0,
              unread_count: 0,
              unread_mention_count: 0,
              latest_message_seq: 0,
              latest_activity_at: '2026-12-23T00:00:00Z',
              created_at: '2026-12-23T00:00:00Z',
            },
          ],
        })
      }
      if (url === `/api/v1/projects/${proj1.id}/memory`) {
        return jsonResponse({
          content: '# Architecture Decisions\n\nUse single PostgreSQL database.',
          updated_at: '2026-12-23T12:00:00Z',
        })
      }
      if (url === `/api/v1/projects/${proj1.id}/topics/${proj1.default_topic_id}/memory`) {
        return jsonResponse({
          content: '# General Summary\n\nFrontend rewrite in progress.',
          updated_at: '2026-12-23T12:30:00Z',
        })
      }
      return jsonResponse({ error: { code: 'not_found', message: 'not found' } }, 404)
    })

    window.history.pushState({}, '', `/projects/${proj1.id}/agents`)
    render(<App />)

    await screen.findByText('Qgent')
    expect(screen.getByText(/Default coding collaborator/i)).toBeInTheDocument()

    // Navigate to Memory via the rail button
    await user.click(screen.getByRole('link', { name: /记忆/i }))
    await screen.findByText('Architecture Decisions')
    expect(screen.getByText(/Use single PostgreSQL database/i)).toBeInTheDocument()

    // Switch to General Topic memory
    await user.click(screen.getByRole('button', { name: /General/i }))
    await screen.findByText('General Summary')
    expect(screen.getByText(/Frontend rewrite in progress/i)).toBeInTheDocument()
  })
})
