import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '@/app/App'
import { useRunStreamStore } from '@/entities/runs/runStreamStore'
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

const topic = {
  id: proj.default_topic_id,
  project_id: proj.id,
  name: 'General',
  is_default: true,
  is_restricted: false,
  pinned: false,
  last_read_seq: 1,
  unread_count: 0,
  unread_mention_count: 0,
  latest_message_seq: 1,
  latest_message_preview: '@Qgent inspect repo',
  latest_activity_at: '2026-12-23T10:00:00Z',
  created_at: '2026-12-23T00:00:00Z',
}

describe('RunStopBar and Right-Side AgentRunPanel workflow', () => {
  const fetchMock = vi.fn<typeof fetch>()

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock)
    vi.stubGlobal('WebSocket', MockSocket)
    fetchMock.mockReset()
    MockSocket.latest = null
    clearSessionTokens()
    setSessionTokens({ accessToken: 'acc-1', refreshToken: 'ref-1' })
    useRunStreamStore.getState().reset()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('keeps chat timeline clean, opens historical run in right-side AgentRunPanel, and shows live RunStopBar with stop control', async () => {
    const user = userEvent.setup()

    const persistedMsgId = '66666666-6666-6666-6666-666666666661'
    const persistedRunId = '77777777-7777-7777-7777-777777777771'
    const liveMsgId = '66666666-6666-6666-6666-666666666662'
    const liveRunId = '77777777-7777-7777-7777-777777777772'

    let messages = [
      {
        id: persistedMsgId,
        seq: 1,
        project_id: proj.id,
        conversation_type: 'topic',
        conversation_id: topic.id,
        sender_type: 'user',
        sender_user_id: alice.id,
        content: '@Qgent inspect repo',
        mentioned_agent_ids: [proj.default_agent_id],
        mentioned_user_ids: [] as string[],
        created_at: '2026-12-23T10:00:00Z',
      },
    ]

    const persistedRun = {
      id: persistedRunId,
      project_id: proj.id,
      conversation_type: 'topic',
      conversation_id: topic.id,
      trigger_message_id: persistedMsgId,
      agent_id: proj.default_agent_id,
      status: 'completed',
      reasoning_content: 'Checked README first before answering.',
      final_content: 'Repo looks healthy.',
      prompt_tokens: 120,
      completion_tokens: 45,
      total_tokens: 165,
      compacted: false,
      tool_calls: [
        {
          seq: 1,
          call_id: 'call_1',
          tool_name: 'read_file',
          kind: 'read_only',
          arguments: '{"path":"README.md"}',
          output: '{"content":"# Qgents"}',
          is_error: false,
          duration_ms: 18,
          created_at: '2026-12-23T10:00:02Z',
        },
      ],
      created_at: '2026-12-23T10:00:01Z',
      finished_at: '2026-12-23T10:00:05Z',
    }

    let runs = [persistedRun]
    let canceledRunId = ''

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
      if (url === `/api/v1/projects/${proj.id}/topics`) return jsonResponse({ topics: [topic] })
      if (url === `/api/v1/projects/${proj.id}/topics/${topic.id}/members`) {
        return jsonResponse({
          members: [
            {
              user_id: alice.id,
              email: alice.email,
              display_name: alice.display_name,
              role: 'PROJECT_ADMIN',
            },
          ],
          agents: [{ agent_id: proj.default_agent_id, name: 'Qgent', is_default: true }],
        })
      }
      if (url === `/api/v1/projects/${proj.id}/dms`) return jsonResponse({ dms: [] })
      if (
        url.startsWith(`/api/v1/projects/${proj.id}/conversations/topic/${topic.id}/messages`) &&
        method === 'GET'
      ) {
        return jsonResponse({ messages })
      }
      if (
        url === `/api/v1/projects/${proj.id}/conversations/topic/${topic.id}/runs` &&
        method === 'GET'
      ) {
        return jsonResponse({ runs })
      }
      if (
        url === `/api/v1/projects/${proj.id}/conversations/topic/${topic.id}/messages` &&
        method === 'POST'
      ) {
        const created = {
          id: liveMsgId,
          seq: 2,
          project_id: proj.id,
          conversation_type: 'topic',
          conversation_id: topic.id,
          sender_type: 'user',
          sender_user_id: alice.id,
          content: '@Qgent run long task',
          mentioned_agent_ids: [proj.default_agent_id],
          mentioned_user_ids: [] as string[],
          created_at: '2026-12-23T10:05:00Z',
        }
        messages = [...messages, created]
        runs = [
          {
            ...persistedRun,
            id: liveRunId,
            trigger_message_id: liveMsgId,
            status: 'running',
            reasoning_content: '',
            final_content: '',
            tool_calls: [],
            finished_at: '',
          },
          ...runs,
        ]
        return jsonResponse(
          {
            message: created,
            triggered_agent_ids: [proj.default_agent_id],
            run_ids: [liveRunId],
          },
          201,
        )
      }
      if (url === `/api/v1/projects/${proj.id}/runs/${liveRunId}/cancel` && method === 'POST') {
        canceledRunId = liveRunId
        const canceled = {
          ...persistedRun,
          id: liveRunId,
          trigger_message_id: liveMsgId,
          status: 'canceled',
          reasoning_content: 'Live thinking chunk',
          final_content: '',
          error_message: 'context canceled',
          tool_calls: [],
        }
        runs = runs.map((r) => (r.id === liveRunId ? canceled : r))
        return jsonResponse(canceled)
      }
      if (url === `/api/v1/projects/${proj.id}/conversations/topic/${topic.id}/read`) {
        return jsonResponse({
          conversation_type: 'topic',
          conversation_id: topic.id,
          last_read_seq: 2,
        })
      }
      return jsonResponse({ error: { code: 'not_found', message: 'not found' } }, 404)
    })

    window.history.pushState({}, '', `/projects/${proj.id}/chat`)
    render(<App />)

    // 1. Wordmark Qgents in top bar has NO SVG icon inside it
    const brandLink = await screen.findByRole('link', { name: /Qgents/i })
    expect(brandLink.querySelector('svg')).toBeNull()

    // 2. Chat timeline does NOT expand tool details inline; clicking run chip opens right-side AgentRunPanel
    const runChip = await screen.findByRole('button', { name: /查看.*运行详情/i })
    expect(screen.queryByText(/Checked README first before answering/i)).not.toBeInTheDocument()

    await user.click(runChip)
    const runPanel = await screen.findByRole('complementary', { name: /运行详情/i })
    await user.click(within(runPanel).getByRole('button', { name: /思考过程/i }))
    await within(runPanel).findByText(/Checked README first before answering/i)
    await user.click(within(runPanel).getByRole('button', { name: /read_file/i }))
    await within(runPanel).findByText(/# Qgents/i)

    // 3. Send a new @Qgent message -> compact RunStopBar appears above composer, clicking opens live run in right panel, stop cancels
    const composer = screen.getByPlaceholderText(/发送消息/i)
    await user.type(composer, '@Qgent run long task')
    await user.click(screen.getByRole('button', { name: /发送/i }))

    await waitFor(() => {
      expect(MockSocket.latest).not.toBeNull()
    })
    MockSocket.latest?.emit({
      type: 'run.started',
      project_id: proj.id,
      conversation_type: 'topic',
      conversation_id: topic.id,
      payload: { run_id: liveRunId, agent_id: proj.default_agent_id, status: 'running' },
    })
    MockSocket.latest?.emit({
      type: 'run.delta',
      project_id: proj.id,
      conversation_type: 'topic',
      conversation_id: topic.id,
      payload: {
        run_id: liveRunId,
        agent_id: proj.default_agent_id,
        content: 'Streaming reply...',
        reasoning_content: 'Live thinking chunk',
      },
    })

    const workbar = await screen.findByRole('region', { name: /Agent 工作状态/i })
    await user.click(within(workbar).getByRole('button', { name: /查看 Qgent 运行详情/i }))

    const livePanel = await screen.findByRole('complementary', { name: /运行详情/i })
    await within(livePanel).findByText(/Streaming reply.../i)

    await user.click(within(workbar).getByRole('button', { name: /停止/i }))
    await waitFor(() => {
      expect(canceledRunId).toBe(liveRunId)
    })
    await within(livePanel).findByText(/已停止/i)
  })
})
