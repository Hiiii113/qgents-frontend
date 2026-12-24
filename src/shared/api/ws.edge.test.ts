import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RealtimeClient } from './ws'

class FakeWebSocket {
  static instances: FakeWebSocket[] = []
  readonly url: string
  readyState = 0
  onopen: (() => void) | null = null
  onmessage: ((ev: { data: string }) => void) | null = null
  onclose: ((ev: { code: number; reason: string }) => void) | null = null
  onerror: (() => void) | null = null

  constructor(url: string) {
    this.url = url
    FakeWebSocket.instances.push(this)
  }

  triggerOpen() {
    this.readyState = 1
    this.onopen?.()
  }

  triggerClose(code = 1006, reason = '') {
    this.readyState = 3
    this.onclose?.({ code, reason })
  }

  close(code = 1000, reason = '') {
    this.triggerClose(code, reason)
  }
}

describe('RealtimeClient reconnect token refresh', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    FakeWebSocket.instances = []
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('refreshes the access token before reopening after an unexpected close', async () => {
    let token = 'expired-token'
    const order: string[] = []
    const refreshAccessToken = vi.fn(async () => {
      order.push('refresh')
      token = 'fresh-token'
      return 'fresh-token'
    })

    const client = new RealtimeClient({
      getAccessToken: () => token,
      refreshAccessToken,
      baseUrl: 'ws://localhost:5173',
      createSocket: (url) => {
        order.push('socket')
        return new FakeWebSocket(url) as unknown as WebSocket
      },
    })
    const reconnected = vi.fn()
    client.onReconnect(reconnected)

    client.connect()
    FakeWebSocket.instances[0]?.triggerOpen()
    order.length = 0

    FakeWebSocket.instances[0]?.triggerClose(1006, 'token expired')
    expect(client.getStatus()).toBe('reconnecting')
    await vi.advanceTimersByTimeAsync(1000)

    expect(refreshAccessToken).toHaveBeenCalledTimes(1)
    expect(order).toEqual(['refresh', 'socket'])
    expect(FakeWebSocket.instances).toHaveLength(2)
    expect(FakeWebSocket.instances[1]?.url).toBe(
      'ws://localhost:5173/api/v1/ws?access_token=fresh-token',
    )

    FakeWebSocket.instances[1]?.triggerOpen()
    expect(client.getStatus()).toBe('connected')
    expect(reconnected).toHaveBeenCalledTimes(1)
    client.disconnect()
  })

  it('still reconnects with the current token when refresh returns null', async () => {
    const refreshAccessToken = vi.fn(async () => null)
    const client = new RealtimeClient({
      getAccessToken: () => 'tok-existing',
      refreshAccessToken,
      baseUrl: 'ws://localhost:5173',
      createSocket: (url) => new FakeWebSocket(url) as unknown as WebSocket,
    })

    client.connect()
    FakeWebSocket.instances[0]?.triggerOpen()
    FakeWebSocket.instances[0]?.triggerClose(1006, 'network drop')
    await vi.advanceTimersByTimeAsync(1000)

    expect(refreshAccessToken).toHaveBeenCalledTimes(1)
    expect(FakeWebSocket.instances).toHaveLength(2)
    expect(FakeWebSocket.instances[1]?.url).toBe(
      'ws://localhost:5173/api/v1/ws?access_token=tok-existing',
    )
    client.disconnect()
  })

  it('does not open a socket when disconnect happens during token refresh', async () => {
    let resolveRefresh!: (token: string | null) => void
    const refreshAccessToken = vi.fn(
      () =>
        new Promise<string | null>((resolve) => {
          resolveRefresh = resolve
        }),
    )
    const client = new RealtimeClient({
      getAccessToken: () => 'tok-old',
      refreshAccessToken,
      baseUrl: 'ws://localhost:5173',
      createSocket: (url) => new FakeWebSocket(url) as unknown as WebSocket,
    })

    client.connect()
    FakeWebSocket.instances[0]?.triggerOpen()
    FakeWebSocket.instances[0]?.triggerClose(1006, 'token expired')
    await vi.advanceTimersByTimeAsync(1000)
    expect(refreshAccessToken).toHaveBeenCalledTimes(1)
    expect(FakeWebSocket.instances).toHaveLength(1)

    client.disconnect()
    resolveRefresh('fresh-token')
    await Promise.resolve()
    await Promise.resolve()

    expect(FakeWebSocket.instances).toHaveLength(1)
    expect(client.getStatus()).toBe('disconnected')
  })
})
