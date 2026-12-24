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

class MockSocket {
  static latest: MockSocket | null = null
  readonly url: string
  readyState = 1
  onopen: (() => void) | null = null
  onmessage: ((ev: { data: string }) => void) | null = null
  onclose: ((ev: { code: number; reason: string }) => void) | null = null
  onerror: (() => void) | null = null

  constructor(url: string) {
    this.url = url
    MockSocket.latest = this
    queueMicrotask(() => {
      this.onopen?.()
    })
  }

  emit(event: unknown) {
    this.onmessage?.({ data: JSON.stringify(event) })
  }

  close() {
    this.readyState = 3
    this.onclose?.({ code: 1000, reason: '' })
  }
}

const alice = {
  id: '11111111-1111-1111-1111-111111111111',
  email: 'alice@example.com',
  display_name: 'Alice',
  created_at: '2026-12-23T00:00:00Z',
}

const bob = {
  user_id: '55555555-5555-5555-5555-555555555555',
  email: 'bob@example.com',
  display_name: 'Bob',
  role: 'MEMBER',
  joined_at: '2026-12-23T00:00:00Z',
}

const proj = {
  id: '22222222-2222-2222-2222-222222222222',
  name: 'Qgents Core',
  description: 'Go rewrite',
  role: 'PROJECT_ADMIN',
  default_agent_id: '33333333-3333-3333-3333-333333333333',
  default_topic_id: '44444444-4444-4444-4444-444444444444',
  created_at: '2026-12-23T00:00:00Z',
  updated_at: '2026-12-23T00:00:00Z',
}

describe('Slice 3: Chat Workspace, Topics, DMs, Mentions, Reply, Pin, and WS', () => {
  const fetchMock = vi.fn<typeof fetch>()

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock)
    vi.stubGlobal('WebSocket', MockSocket)
    fetchMock.mockReset()
    MockSocket.latest = null
    clearSessionTokens()
    setSessionTokens({ accessToken: 'acc-1', refreshToken: 'ref-1' })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('loads topic messages, marks read, sends reply with idempotency/admin_confirmed, pins topic, and receives WS message', async () => {
    const user = userEvent.setup()

    const topic1 = {
      id: proj.default_topic_id,
      project_id: proj.id,
      name: 'General',
      is_default: true,
      is_restricted: false,
      pinned: false,
      last_read_seq: 0,
      unread_count: 1,
      unread_mention_count: 1,
      latest_message_seq: 1,
      latest_message_preview: 'Welcome to Qgents',
      latest_activity_at: '2026-12-23T10:00:00Z',
      created_at: '2026-12-23T00:00:00Z',
    }

    const msg1: {
      id: string
      seq: number
      project_id: string
      conversation_type: string
      conversation_id: string
      sender_type: string
      sender_user_id: string
      content: string
      reply_to_id?: string
      client_message_id?: string
      mentioned_agent_ids: string[]
      mentioned_user_ids: string[]
      created_at: string
    } = {
      id: '66666666-6666-6666-6666-666666666661',
      seq: 1,
      project_id: proj.id,
      conversation_type: 'topic',
      conversation_id: topic1.id,
      sender_type: 'user',
      sender_user_id: bob.user_id,
      content: 'Welcome to Qgents',
      mentioned_agent_ids: [],
      mentioned_user_ids: [alice.id],
      created_at: '2026-12-23T10:00:00Z',
    }

    let messages = [msg1]
    let markedReadId = ''
    let sentBody: Record<string, unknown> | null = null
    let topicPinned = false

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      if (url === '/api/v1/me') return jsonResponse(alice)
      if (url === '/api/v1/projects') return jsonResponse({ projects: [proj] })
      if (url === `/api/v1/projects/${proj.id}`) return jsonResponse(proj)
      if (url === `/api/v1/projects/${proj.id}/members`) {
        return jsonResponse({
          members: [
            {
              user_id: alice.id,
              email: alice.email,
              display_name: alice.display_name,
              role: 'PROJECT_ADMIN',
              joined_at: '2026-12-23T00:00:00Z',
            },
            bob,
          ],
        })
      }
      if (url === `/api/v1/projects/${proj.id}/agents`) {
        return jsonResponse({
          agents: [
            {
              id: proj.default_agent_id,
              project_id: proj.id,
              name: 'Qgent',
              system_prompt: 'Default agent',
              is_default: true,
              created_at: '2026-12-23T00:00:00Z',
            },
          ],
        })
      }
      if (url === `/api/v1/projects/${proj.id}/topics` && method === 'GET') {
        return jsonResponse({ topics: [{ ...topic1, pinned: topicPinned }] })
      }
      if (url === `/api/v1/projects/${proj.id}/topics/${topic1.id}/members` && method === 'GET') {
        return jsonResponse({
          members: [
            {
              user_id: alice.id,
              email: alice.email,
              display_name: alice.display_name,
              role: 'PROJECT_ADMIN',
            },
            {
              user_id: bob.user_id,
              email: bob.email,
              display_name: bob.display_name,
              role: bob.role,
            },
          ],
          agents: [{ agent_id: proj.default_agent_id, name: 'Qgent', is_default: true }],
        })
      }
      if (url === `/api/v1/projects/${proj.id}/topics/${topic1.id}/pin` && method === 'PUT') {
        const body = JSON.parse(String(init?.body)) as { pinned: boolean }
        topicPinned = body.pinned
        return jsonResponse({ topic_id: topic1.id, pinned: topicPinned })
      }
      if (url === `/api/v1/projects/${proj.id}/dms` && method === 'GET') {
        return jsonResponse({ dms: [] })
      }
      if (
        url.startsWith(`/api/v1/projects/${proj.id}/conversations/topic/${topic1.id}/messages`) &&
        method === 'GET'
      ) {
        return jsonResponse({ messages })
      }
      if (
        url === `/api/v1/projects/${proj.id}/conversations/topic/${topic1.id}/read` &&
        method === 'PUT'
      ) {
        const body = JSON.parse(String(init?.body)) as { last_read_message_id: string }
        markedReadId = body.last_read_message_id
        return jsonResponse({
          conversation_type: 'topic',
          conversation_id: topic1.id,
          last_read_seq: 1,
        })
      }
      if (
        url === `/api/v1/projects/${proj.id}/conversations/topic/${topic1.id}/messages` &&
        method === 'POST'
      ) {
        sentBody = JSON.parse(String(init?.body)) as Record<string, unknown>
        const created = {
          id: '66666666-6666-6666-6666-666666666662',
          seq: 2,
          project_id: proj.id,
          conversation_type: 'topic',
          conversation_id: topic1.id,
          sender_type: 'user',
          sender_user_id: alice.id,
          content: String(sentBody.content ?? ''),
          reply_to_id: typeof sentBody.reply_to_id === 'string' ? sentBody.reply_to_id : undefined,
          client_message_id:
            typeof sentBody.client_message_id === 'string' ? sentBody.client_message_id : undefined,
          mentioned_agent_ids: [proj.default_agent_id],
          mentioned_user_ids: [],
          created_at: '2026-12-23T10:05:00Z',
        }
        messages = [...messages, created]
        return jsonResponse(
          {
            message: created,
            triggered_agent_ids: [proj.default_agent_id],
            run_ids: ['77777777-7777-7777-7777-777777777771'],
          },
          201,
        )
      }
      if (url.endsWith('/runs')) {
        return jsonResponse({ runs: [] })
      }
      return jsonResponse({ error: { code: 'not_found', message: 'not found' } }, 404)
    })

    window.history.pushState({}, '', `/projects/${proj.id}/chat`)
    render(<App />)

    await screen.findAllByText('Welcome to Qgents')

    // Automatic read cursor push on opening topic
    await waitFor(() => {
      expect(markedReadId).toBe(msg1.id)
    })

    // Pin the topic from chat header
    await user.click(screen.getByRole('button', { name: /置顶话题/i }))
    await waitFor(() => {
      expect(topicPinned).toBe(true)
    })

    // Reply to msg1 with @Qgent + admin_confirmed checkbox
    await user.click(screen.getByRole('button', { name: /回复/i }))
    const composer = screen.getByPlaceholderText(/发送消息/i)
    await user.type(composer, '@Qgent record project rule')
    const confirmToggle = await screen.findByLabelText(/允许更新项目记忆/i)
    await user.click(confirmToggle)
    await user.click(screen.getByRole('button', { name: /发送/i }))

    await waitFor(() => {
      expect(sentBody).not.toBeNull()
      expect(sentBody?.reply_to_id).toBe(msg1.id)
      expect(sentBody?.admin_confirmed).toBe(true)
      const clientId = sentBody?.client_message_id
      expect(typeof clientId).toBe('string')
      expect(typeof clientId === 'string' ? clientId.length : 0).toBeGreaterThan(0)
    })

    // Receive a real-time WS message.created from Bob and verify it appears live
    await waitFor(() => {
      expect(MockSocket.latest).not.toBeNull()
    })
    MockSocket.latest?.emit({
      type: 'message.created',
      project_id: proj.id,
      conversation_type: 'topic',
      conversation_id: topic1.id,
      payload: {
        id: '66666666-6666-6666-6666-666666666663',
        seq: 3,
        project_id: proj.id,
        conversation_type: 'topic',
        conversation_id: topic1.id,
        sender_type: 'user',
        sender_user_id: bob.user_id,
        content: 'Live WS update from Bob',
        mentioned_agent_ids: [],
        mentioned_user_ids: [],
        created_at: '2026-12-23T10:06:00Z',
      },
      timestamp: '2026-12-23T10:06:00Z',
    })

    await screen.findByText('Live WS update from Bob')
  })
})
