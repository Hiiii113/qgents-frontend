import { useSyncExternalStore } from 'react'
import { z } from 'zod'
import { getApiBaseUrl, getSessionTokens, refreshSessionAccessToken } from './http'

export const realtimeFrameSchema = z.object({
  type: z.string(),
  scope: z.enum(['project', 'notification']),
  projectId: z.string().nullish(),
  topicId: z.string().nullish(),
  recipientUserId: z.string().nullish(),
  resourceId: z.string().nullish(),
  payload: z.record(z.string(), z.unknown()).default({}),
  sentAt: z.union([z.string(), z.number()]).nullish(),
})

export type RealtimeFrame = z.infer<typeof realtimeFrameSchema>
export type RealtimeStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'disconnected'

const RETRY_DELAYS_MS = [1000, 2000, 4000, 8000, 16000, 30000] as const

export function buildRealtimeWsUrl(token: string): string {
  const base = getApiBaseUrl()
  const wsBase = /^https?:\/\//i.test(base)
    ? base.replace(/^http/i, 'ws')
    : `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}${base}`
  return `${wsBase}/ws/realtime?token=${encodeURIComponent(token)}`
}

type FrameListener = (frame: RealtimeFrame) => void
type StatusListener = (status: RealtimeStatus) => void
type ReconnectListener = () => void

export class RealtimeClient {
  private socket: WebSocket | null = null
  private status: RealtimeStatus = 'idle'
  private retryAttempt = 0
  private retryTimer: ReturnType<typeof setTimeout> | null = null
  private active = false
  private openedOnce = false
  private hadHello = false

  private readonly frameListeners = new Set<FrameListener>()
  private readonly statusListeners = new Set<StatusListener>()
  private readonly reconnectListeners = new Set<ReconnectListener>()

  private readonly createSocket: (url: string) => WebSocket
  private readonly readToken: () => string | null
  private readonly refreshToken: () => Promise<string | null>

  constructor(deps?: {
    createSocket?: (url: string) => WebSocket
    readToken?: () => string | null
    refreshToken?: () => Promise<string | null>
  }) {
    this.createSocket = deps?.createSocket ?? ((url) => new WebSocket(url))
    this.readToken = deps?.readToken ?? (() => getSessionTokens()?.accessToken ?? null)
    this.refreshToken = deps?.refreshToken ?? refreshSessionAccessToken
  }

  getStatus(): RealtimeStatus {
    return this.status
  }

  connect(): void {
    if (this.active) return
    this.active = true
    this.openSocket()
  }

  disconnect(): void {
    this.active = false
    this.clearRetryTimer()
    this.closeSocket()
    this.hadHello = false
    this.retryAttempt = 0
    this.setStatus('idle')
  }

  onFrame(listener: FrameListener): () => void {
    this.frameListeners.add(listener)
    return () => this.frameListeners.delete(listener)
  }

  onStatus(listener: StatusListener): () => void {
    this.statusListeners.add(listener)
    return () => this.statusListeners.delete(listener)
  }

  onReconnect(listener: ReconnectListener): () => void {
    this.reconnectListeners.add(listener)
    return () => this.reconnectListeners.delete(listener)
  }

  private setStatus(next: RealtimeStatus): void {
    if (this.status === next) return
    this.status = next
    for (const listener of this.statusListeners) {
      listener(next)
    }
  }

  private clearRetryTimer(): void {
    if (this.retryTimer !== null) {
      clearTimeout(this.retryTimer)
      this.retryTimer = null
    }
  }

  private closeSocket(): void {
    if (!this.socket) return
    const ws = this.socket
    this.socket = null
    ws.onopen = null
    ws.onmessage = null
    ws.onclose = null
    ws.onerror = null
    try {
      ws.close()
    } catch {
      // ignore already closed socket
    }
  }

  private openSocket(tokenOverride?: string | null): void {
    if (!this.active || this.socket) return
    const token = tokenOverride ?? this.readToken()
    if (!token) {
      this.setStatus('disconnected')
      return
    }

    this.openedOnce = false
    this.setStatus(this.hadHello ? 'reconnecting' : 'connecting')

    let ws: WebSocket
    try {
      ws = this.createSocket(buildRealtimeWsUrl(token))
    } catch {
      this.setStatus('disconnected')
      this.scheduleReconnect()
      return
    }

    this.socket = ws
    ws.onopen = () => {
      if (this.socket !== ws) return
      this.openedOnce = true
    }

    ws.onmessage = (event: MessageEvent) => {
      if (this.socket !== ws) return
      this.handleMessage(event.data)
    }

    ws.onerror = () => {
      // onclose drives reconnection
    }

    ws.onclose = () => {
      if (this.socket !== ws) return
      this.socket = null
      if (!this.active) return

      this.setStatus('reconnecting')
      if (this.openedOnce) {
        this.scheduleReconnect()
      } else {
        void this.refreshToken().then((refreshed) => {
          if (!this.active) return
          this.scheduleReconnect(refreshed)
        })
      }
    }
  }

  private handleMessage(rawData: unknown): void {
    if (typeof rawData !== 'string') return
    let parsedJson: unknown
    try {
      parsedJson = JSON.parse(rawData)
    } catch {
      return
    }

    if (
      parsedJson &&
      typeof parsedJson === 'object' &&
      (parsedJson as Record<string, unknown>).type === 'hello'
    ) {
      const isReconnect = this.hadHello
      this.hadHello = true
      this.retryAttempt = 0
      this.setStatus('connected')
      if (isReconnect) {
        for (const listener of this.reconnectListeners) {
          listener()
        }
      }
      return
    }

    const frame = realtimeFrameSchema.safeParse(parsedJson)
    if (!frame.success) {
      if (import.meta.env.DEV) {
        console.warn('[realtime] dropped malformed frame:', parsedJson, frame.error.issues)
      }
      return
    }

    for (const listener of this.frameListeners) {
      listener(frame.data)
    }
  }

  private scheduleReconnect(tokenOverride?: string | null): void {
    if (!this.active || this.retryTimer !== null) return
    const index = Math.min(this.retryAttempt, RETRY_DELAYS_MS.length - 1)
    const delay = RETRY_DELAYS_MS[index] ?? 1000
    this.retryAttempt += 1
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null
      this.openSocket(tokenOverride)
    }, delay)
  }
}

export const realtimeClient = new RealtimeClient()

export function useRealtimeStatus(): RealtimeStatus {
  return useSyncExternalStore(
    (cb) => realtimeClient.onStatus(() => cb()),
    () => realtimeClient.getStatus(),
    () => 'idle',
  )
}
