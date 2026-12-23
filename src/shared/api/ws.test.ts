import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RealtimeClient, type RealtimeEvent } from './ws'

class FakeWebSocket {
  static instances: FakeWebSocket[] = []
  static CONNECTING = 0
  static OPEN = 1
  static CLOSING = 2
  static CLOSED = 3

  readonly url: string
  readyState = FakeWebSocket.CONNECTING
  onopen: (() => void) | null = null
  onmessage: ((ev: { data: string }) => void) | null = null
  onclose: ((ev: { code: number; reason: string }) => void) | null = null
  onerror: (() => void) | null = null

  constructor(url: string) {
    this.url = url
    FakeWebSocket.instances.push(this)
  }

  triggerOpen() {
    this.readyState = FakeWebSocket.OPEN
    this.onopen?.()
  }

  triggerMessage(data: unknown) {
    this.onmessage?.({ data: typeof data === 'string' ? data : JSON.stringify(data) })
  }

  triggerClose(code = 1006, reason = '') {
    this.readyState = FakeWebSocket.CLOSED
    this.onclose?.({ code, reason })
  }

  close(code = 1000, reason = '') {
    this.triggerClose(code, reason)
  }
}

describe('RealtimeClient WebSocket FSM', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    FakeWebSocket.instances = []
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('connects with access_token, dispatches valid events, and ignores malformed payloads', () => {
    let token = 'tok-a'
    const client = new RealtimeClient({
      getAccessToken: () => token,
      createSocket: (url) => new FakeWebSocket(url) as unknown as WebSocket,
      baseUrl: 'ws://localhost:5173',
    })

    const received: RealtimeEvent[] = []
    const statuses: string[] = []
    client.onEvent((ev) => received.push(ev))
    client.onStatus((s) => statuses.push(s))

    client.connect()
    expect(FakeWebSocket.instances).toHaveLength(1)
    expect(FakeWebSocket.instances[0]?.url).toBe('ws://localhost:5173/api/v1/ws?access_token=tok-a')
    expect(statuses).toContain('connecting')

    FakeWebSocket.instances[0]?.triggerOpen()
    expect(client.getStatus()).toBe('connected')

    FakeWebSocket.instances[0]?.triggerMessage('not-json{{{')
    FakeWebSocket.instances[0]?.triggerMessage({
      type: 'message.created',
      project_id: 'p1',
      conversation_type: 'topic',
      conversation_id: 't1',
      payload: { id: 'm1', seq: 5, content: 'hello' },
      timestamp: '2026-12-23T00:00:00Z',
    })

    expect(received).toHaveLength(1)
    expect(received[0]?.type).toBe('message.created')
    expect(received[0]?.conversation_id).toBe('t1')

    token = 'tok-b'
    client.disconnect()
    expect(client.getStatus()).toBe('disconnected')
  })

  it('reconnects with backoff using latest access_token and invokes onReconnect after recovery', () => {
    let token = 'tok-1'
    const client = new RealtimeClient({
      getAccessToken: () => token,
      createSocket: (url) => new FakeWebSocket(url) as unknown as WebSocket,
      baseUrl: 'ws://localhost:5173',
    })

    const reconnected = vi.fn()
    client.onReconnect(reconnected)

    client.connect()
    FakeWebSocket.instances[0]?.triggerOpen()
    expect(reconnected).toHaveBeenCalledTimes(0)

    token = 'tok-2'
    FakeWebSocket.instances[0]?.triggerClose(1006, 'network drop')
    expect(client.getStatus()).toBe('reconnecting')

    vi.advanceTimersByTime(1500)
    expect(FakeWebSocket.instances).toHaveLength(2)
    expect(FakeWebSocket.instances[1]?.url).toBe('ws://localhost:5173/api/v1/ws?access_token=tok-2')

    FakeWebSocket.instances[1]?.triggerOpen()
    expect(client.getStatus()).toBe('connected')
    expect(reconnected).toHaveBeenCalledTimes(1)

    client.disconnect()
    vi.advanceTimersByTime(10000)
    expect(FakeWebSocket.instances).toHaveLength(2)
  })
})
