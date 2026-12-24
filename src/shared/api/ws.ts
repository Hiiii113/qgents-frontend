import { z } from 'zod'
import { getSessionTokens, refreshSessionAccessToken } from './http'

export type RealtimeStatus = 'disconnected' | 'connecting' | 'connected' | 'reconnecting'

export const realtimeEventSchema = z.object({
  type: z.string(),
  project_id: z.string().optional(),
  conversation_type: z.string().optional(),
  conversation_id: z.string().optional(),
  payload: z.unknown().optional(),
  timestamp: z.string().optional(),
})

export type RealtimeEvent = z.infer<typeof realtimeEventSchema>

export interface RealtimeClientOptions {
  getAccessToken: () => string | null | undefined
  refreshAccessToken?: () => Promise<string | null>
  baseUrl?: string
  createSocket?: (url: string) => WebSocket
}

type EventListener = (event: RealtimeEvent) => void
type StatusListener = (status: RealtimeStatus) => void
type ReconnectListener = () => void

const INITIAL_RECONNECT_DELAY_MS = 1000
const MAX_RECONNECT_DELAY_MS = 30000

function buildWebSocketUrl(baseUrl: string | undefined, token: string): string | null {
  let resolvedBase = baseUrl?.trim()
  if (!resolvedBase) {
    if (typeof window === 'undefined') return null
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    resolvedBase = `${protocol}//${window.location.host}`
  }
  const normalizedBase = resolvedBase.replace(/\/+$/, '')
  return `${normalizedBase}/api/v1/ws?access_token=${encodeURIComponent(token)}`
}

export class RealtimeClient {
  private readonly getAccessToken: () => string | null | undefined
  private readonly refreshAccessToken?: () => Promise<string | null>
  private readonly baseUrl?: string
  private readonly createSocket: (url: string) => WebSocket
  private readonly eventListeners = new Set<EventListener>()
  private readonly statusListeners = new Set<StatusListener>()
  private readonly reconnectListeners = new Set<ReconnectListener>()

  private socket: WebSocket | null = null
  private status: RealtimeStatus = 'disconnected'
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null
  private reconnectAttempt = 0
  private hadConnected = false
  private intentionallyClosed = false
  private browserListenersAttached = false
  private refreshInFlight = false

  private readonly handleOnline = () => {
    if (this.status === 'reconnecting') this.attemptReconnectNow()
  }

  private readonly handleVisibilityChange = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
      if (this.status === 'reconnecting') this.attemptReconnectNow()
    }
  }

  constructor(options: RealtimeClientOptions) {
    this.getAccessToken = options.getAccessToken
    this.refreshAccessToken = options.refreshAccessToken
    this.baseUrl = options.baseUrl
    this.createSocket =
      options.createSocket ??
      ((url: string) => {
        if (typeof WebSocket === 'undefined') {
          throw new Error('WebSocket is not available in this environment')
        }
        return new WebSocket(url)
      })
  }

  onEvent(listener: EventListener): () => void {
    this.eventListeners.add(listener)
    return () => {
      this.eventListeners.delete(listener)
    }
  }

  onStatus(listener: StatusListener): () => void {
    this.statusListeners.add(listener)
    return () => {
      this.statusListeners.delete(listener)
    }
  }

  onReconnect(listener: ReconnectListener): () => void {
    this.reconnectListeners.add(listener)
    return () => {
      this.reconnectListeners.delete(listener)
    }
  }

  getStatus(): RealtimeStatus {
    return this.status
  }

  connect(): void {
    if (
      this.status === 'connected' ||
      this.status === 'connecting' ||
      this.status === 'reconnecting'
    ) {
      return
    }
    this.intentionallyClosed = false
    this.hadConnected = false
    this.reconnectAttempt = 0
    this.attachBrowserListeners()
    this.openSocket('connecting')
  }

  disconnect(): void {
    this.intentionallyClosed = true
    this.clearReconnectTimer()
    this.detachBrowserListeners()
    this.reconnectAttempt = 0
    this.hadConnected = false
    const socket = this.socket
    this.socket = null
    if (socket) {
      socket.onopen = null
      socket.onmessage = null
      socket.onclose = null
      socket.onerror = null
      try {
        socket.close(1000, 'client disconnect')
      } catch {
        try {
          socket.close()
        } catch {
          // Closing an already-closed socket is harmless.
        }
      }
    }
    this.setStatus('disconnected')
  }

  private openSocket(nextStatus: RealtimeStatus, accessTokenOverride?: string | null): void {
    if (this.intentionallyClosed) return
    const token = accessTokenOverride ?? this.getAccessToken()
    if (!token) {
      this.setStatus('disconnected')
      return
    }
    const url = buildWebSocketUrl(this.baseUrl, token)
    if (!url) {
      this.setStatus('disconnected')
      return
    }

    let socket: WebSocket
    try {
      socket = this.createSocket(url)
    } catch {
      this.setStatus('disconnected')
      return
    }
    this.socket = socket
    this.setStatus(nextStatus)

    socket.onopen = () => {
      if (this.socket !== socket) return
      const isReconnect = this.hadConnected || nextStatus === 'reconnecting'
      this.hadConnected = true
      this.reconnectAttempt = 0
      this.setStatus('connected')
      if (isReconnect) this.notifyReconnect()
    }

    socket.onmessage = (event: MessageEvent) => {
      if (this.socket !== socket) return
      this.handleMessage(event.data)
    }

    socket.onclose = () => {
      if (this.socket !== socket) return
      this.socket = null
      if (this.intentionallyClosed) {
        this.setStatus('disconnected')
        return
      }
      this.scheduleReconnect()
    }

    socket.onerror = () => {
      // The close event that follows drives reconnection.
    }
  }

  private handleMessage(data: unknown): void {
    if (typeof data !== 'string') return
    let raw: unknown
    try {
      raw = JSON.parse(data)
    } catch {
      return
    }
    const parsed = realtimeEventSchema.safeParse(raw)
    if (!parsed.success) return
    for (const listener of [...this.eventListeners]) {
      try {
        listener(parsed.data)
      } catch {
        // Listener failures must not break the socket state machine.
      }
    }
  }

  private scheduleReconnect(): void {
    if (this.intentionallyClosed) return
    this.setStatus('reconnecting')
    if (this.reconnectTimer !== null) return
    const delay = Math.min(
      INITIAL_RECONNECT_DELAY_MS * 2 ** this.reconnectAttempt,
      MAX_RECONNECT_DELAY_MS,
    )
    this.reconnectAttempt += 1
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null
      if (this.status !== 'reconnecting' || this.intentionallyClosed) return
      void this.reconnectWithRefresh()
    }, delay)
  }

  private attemptReconnectNow(): void {
    if (this.intentionallyClosed || this.status !== 'reconnecting') return
    if (this.socket !== null) return
    this.clearReconnectTimer()
    void this.reconnectWithRefresh()
  }

  private async reconnectWithRefresh(): Promise<void> {
    if (this.intentionallyClosed || this.status !== 'reconnecting') return
    if (this.socket !== null || this.refreshInFlight) return
    if (!this.refreshAccessToken) {
      this.openSocket('reconnecting')
      return
    }
    this.refreshInFlight = true
    let refreshedToken: string | null = null
    try {
      refreshedToken = await this.refreshAccessToken()
    } catch {
      refreshedToken = null
    } finally {
      this.refreshInFlight = false
    }
    if (this.intentionallyClosed || this.status !== 'reconnecting' || this.socket !== null) return
    this.openSocket('reconnecting', refreshedToken)
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
  }

  private setStatus(next: RealtimeStatus): void {
    if (this.status === next) return
    this.status = next
    for (const listener of [...this.statusListeners]) {
      try {
        listener(next)
      } catch {
        // Listener failures must not affect status transitions.
      }
    }
  }

  private notifyReconnect(): void {
    for (const listener of [...this.reconnectListeners]) {
      try {
        listener()
      } catch {
        // Listener failures must not break the socket state machine.
      }
    }
  }

  private attachBrowserListeners(): void {
    if (this.browserListenersAttached) return
    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.handleOnline)
      this.browserListenersAttached = true
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange)
    }
  }

  private detachBrowserListeners(): void {
    if (!this.browserListenersAttached) return
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.handleOnline)
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange)
    }
    this.browserListenersAttached = false
  }
}

export const realtimeClient = new RealtimeClient({
  getAccessToken: () => getSessionTokens()?.accessToken,
  refreshAccessToken: refreshSessionAccessToken,
})
