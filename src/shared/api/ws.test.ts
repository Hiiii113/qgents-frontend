import { afterEach, describe, expect, it, vi } from 'vitest'
import { RealtimeClient, type RealtimeFrame } from './ws'

class FakeWebSocket {
  readonly url: string
  onopen: ((ev: Event) => void) | null = null
  onmessage: ((ev: MessageEvent) => void) | null = null
  onclose: ((ev: CloseEvent) => void) | null = null
  onerror: ((ev: Event) => void) | null = null
  closed = false

  constructor(url: string) {
    this.url = url
  }

  emitOpen() {
    this.onopen?.(new Event('open'))
  }

  emitMessage(data: unknown) {
    this.onmessage?.(new MessageEvent('message', { data: JSON.stringify(data) }))
  }

  emitClose() {
    this.onclose?.(new CloseEvent('close'))
  }

  close() {
    this.closed = true
  }
}

describe('RealtimeClient', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('connects with ?token=, transitions to connected on hello, and dispatches frames', () => {
    const sockets: FakeWebSocket[] = []
    const client = new RealtimeClient({
      createSocket: (url) => {
        const ws = new FakeWebSocket(url)
        sockets.push(ws)
        return ws as unknown as WebSocket
      },
      readToken: () => 'tok-abc',
      refreshToken: async () => 'tok-next',
    })

    const received: RealtimeFrame[] = []
    client.onFrame((f) => received.push(f))
    client.connect()

    expect(sockets).toHaveLength(1)
    expect(sockets[0]?.url).toContain('/api/v1/ws/realtime?token=tok-abc')
    expect(client.getStatus()).toBe('connecting')

    sockets[0]?.emitOpen()
    sockets[0]?.emitMessage({ type: 'hello', userId: 'u1' })
    expect(client.getStatus()).toBe('connected')

    sockets[0]?.emitMessage({
      type: 'message.created',
      scope: 'project',
      projectId: 'p1',
      topicId: 't1',
      payload: { id: 'm1' },
      sentAt: 1798264812.698605,
    })
    sockets[0]?.emitMessage({
      type: 'agent-run.updated',
      scope: 'project',
      projectId: 'p1',
      topicId: 't1',
      payload: { runId: 'r1', status: 'RUNNING' },
      sentAt: '2026-12-26T06:00:12.698Z',
    })
    expect(received).toHaveLength(2)
    expect(received[0]?.projectId).toBe('p1')
    expect(received[1]?.type).toBe('agent-run.updated')

    client.disconnect()
    expect(client.getStatus()).toBe('idle')
  })

  it('refreshes token on handshake failure and reconnects', async () => {
    vi.useFakeTimers()
    const sockets: FakeWebSocket[] = []
    const refreshToken = vi.fn(async () => 'tok-refreshed')
    const client = new RealtimeClient({
      createSocket: (url) => {
        const ws = new FakeWebSocket(url)
        sockets.push(ws)
        return ws as unknown as WebSocket
      },
      readToken: () => 'tok-stale',
      refreshToken,
    })

    client.connect()
    sockets[0]?.emitClose()
    await Promise.resolve()
    vi.advanceTimersByTime(1000)

    expect(refreshToken).toHaveBeenCalledTimes(1)
    expect(sockets).toHaveLength(2)
    expect(sockets[1]?.url).toContain('token=tok-refreshed')
    client.disconnect()
  })
})
