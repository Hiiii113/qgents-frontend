import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { z } from 'zod'
import {
  applyMessagePinInCache,
  applyMessagePinStateInCache,
  type ConversationType,
  chatApi,
  chatKeys,
  conversationTypeSchema,
  type DirectConversation,
  messageSchema,
  readCursorSchema,
  type Topic,
  updateConversationSummariesForMessage,
  upsertMessageInCache,
} from '@/entities/chat'
import { runsKeys, useRunStreamStore } from '@/entities/runs'
import { getSessionTokens } from '@/shared/api/http'
import { realtimeClient } from '@/shared/api/ws'

export interface ActiveChatConversation {
  conversationType: ConversationType
  conversationId: string
}

const pinStatePayloadSchema = z.object({
  id: z.string(),
  pinned_at: z.string().nullish(),
  pinned_by: z.string().optional(),
})

export interface UseChatRealtimeOptions {
  projectId: string
  activeConversation: ActiveChatConversation | null
  currentUserId?: string
}

function conversationKey(type: ConversationType, id: string): string {
  return `${type}:${id}`
}

const RUN_REFRESH_EVENT_TYPES = new Set(['run.completed', 'run.failed', 'run.canceled'])
const TOOL_FINISH_INVALIDATION_DELAY_MS = 150

function maxSeqInList(value: unknown): number | null {
  if (!Array.isArray(value)) return null
  let max = 0
  for (const item of value) {
    if (typeof item !== 'object' || item === null || !('seq' in item)) continue
    const seq = item.seq
    if (typeof seq === 'number') max = Math.max(max, seq)
  }
  return max
}

export function useChatRealtime({
  projectId,
  activeConversation,
  currentUserId,
}: UseChatRealtimeOptions): void {
  const queryClient = useQueryClient()
  const activeRef = useRef(activeConversation)
  const currentUserIdRef = useRef(currentUserId)
  const lastSyncedSeqRef = useRef<Map<string, number>>(new Map())
  const catchUpAbortRef = useRef<AbortController | null>(null)
  activeRef.current = activeConversation
  currentUserIdRef.current = currentUserId

  const activeKey = activeConversation
    ? conversationKey(activeConversation.conversationType, activeConversation.conversationId)
    : ''

  useEffect(() => {
    void activeKey
    return () => {
      catchUpAbortRef.current?.abort()
      catchUpAbortRef.current = null
    }
  }, [activeKey])

  useEffect(() => {
    if (!projectId) return

    const pendingDelayedInvalidations = new Set<ReturnType<typeof setTimeout>>()
    const scheduleDelayedInvalidation = (
      conversationType: ConversationType,
      conversationId: string,
    ) => {
      const timer = setTimeout(() => {
        pendingDelayedInvalidations.delete(timer)
        void queryClient.invalidateQueries({
          queryKey: runsKeys.conversation(projectId, conversationType, conversationId),
        })
      }, TOOL_FINISH_INVALIDATION_DELAY_MS)
      pendingDelayedInvalidations.add(timer)
    }

    const unsubscribeCache = queryClient.getQueryCache().subscribe((event) => {
      if (event.type !== 'updated' || event.action.type !== 'success') return
      const queryKey = event.query.queryKey
      if (
        !Array.isArray(queryKey) ||
        queryKey[0] !== 'chat' ||
        queryKey[1] !== 'messages' ||
        queryKey[2] !== projectId
      ) {
        return
      }
      const parsedType = conversationTypeSchema.safeParse(queryKey[3])
      const conversationId = queryKey[4]
      if (!parsedType.success || typeof conversationId !== 'string') return
      const maxSeq = maxSeqInList(event.query.state.data)
      if (maxSeq === null) return
      const key = conversationKey(parsedType.data, conversationId)
      const previous = lastSyncedSeqRef.current.get(key) ?? 0
      if (maxSeq > previous) lastSyncedSeqRef.current.set(key, maxSeq)
    })

    const unsubscribeEvents = realtimeClient.onEvent((event) => {
      if (event.type.startsWith('run.')) {
        if (event.project_id !== projectId) return
        useRunStreamStore.getState().handleRunEvent(event)
        const parsedType = conversationTypeSchema.safeParse(event.conversation_type)
        const active = activeRef.current
        const conversationType = parsedType.success ? parsedType.data : active?.conversationType
        const conversationId = event.conversation_id || active?.conversationId
        if (event.type === 'run.started') {
          if (
            active &&
            conversationType === active.conversationType &&
            conversationId === active.conversationId
          ) {
            void queryClient.invalidateQueries({
              queryKey: runsKeys.conversation(
                projectId,
                active.conversationType,
                active.conversationId,
              ),
            })
          }
          return
        }
        if (event.type === 'run.tool_finish') {
          if (conversationType && conversationId) {
            scheduleDelayedInvalidation(conversationType, conversationId)
          }
          return
        }
        if (RUN_REFRESH_EVENT_TYPES.has(event.type)) {
          if (conversationType && conversationId) {
            void queryClient.invalidateQueries({
              queryKey: runsKeys.conversation(projectId, conversationType, conversationId),
            })
          }
        }
        return
      }

      if (event.project_id && event.project_id !== projectId) return

      if (event.type === 'message.created') {
        const parsed = messageSchema.safeParse(event.payload)
        if (!parsed.success) return
        const message = parsed.data
        if (message.project_id !== projectId) return

        if (message.sender_type === 'agent') {
          useRunStreamStore
            .getState()
            .markReplyDelivered(message.conversation_id, message.sender_agent_id ?? '')
        }

        upsertMessageInCache(
          queryClient,
          projectId,
          message.conversation_type,
          message.conversation_id,
          message,
        )
        const ownMessage =
          message.sender_type === 'user' &&
          currentUserIdRef.current !== undefined &&
          message.sender_user_id === currentUserIdRef.current
        const mentionsCurrentUser = Boolean(
          currentUserIdRef.current && message.mentioned_user_ids.includes(currentUserIdRef.current),
        )
        updateConversationSummariesForMessage(queryClient, projectId, message, {
          incrementUnread: !ownMessage,
          incrementMention: !ownMessage && mentionsCurrentUser,
        })

        if (message.conversation_type === 'topic') {
          const topics = queryClient.getQueryData<Topic[]>(chatKeys.topics(projectId))
          if (topics && !topics.some((topic) => topic.id === message.conversation_id)) {
            void queryClient.invalidateQueries({ queryKey: chatKeys.topics(projectId) })
          }
        } else {
          const dms = queryClient.getQueryData<DirectConversation[]>(chatKeys.dms(projectId))
          if (dms && !dms.some((dm) => dm.id === message.conversation_id)) {
            void queryClient.invalidateQueries({ queryKey: chatKeys.dms(projectId) })
          }
        }
        return
      }

      if (event.type === 'message.pinned' || event.type === 'message.unpinned') {
        const parsed = messageSchema.safeParse(event.payload)
        if (parsed.success) {
          if (parsed.data.project_id !== projectId) return
          applyMessagePinInCache(queryClient, projectId, parsed.data)
          return
        }
        const pinState = pinStatePayloadSchema.safeParse(event.payload)
        const conversationType = conversationTypeSchema.safeParse(event.conversation_type)
        if (pinState.success && conversationType.success && event.conversation_id) {
          const pinnedAt =
            event.type === 'message.pinned'
              ? (pinState.data.pinned_at ?? new Date().toISOString())
              : null
          applyMessagePinStateInCache(
            queryClient,
            projectId,
            conversationType.data,
            event.conversation_id,
            pinState.data.id,
            pinnedAt,
            pinState.data.pinned_by,
          )
        }
        return
      }

      if (event.type === 'read.updated') {
        const parsed = readCursorSchema.safeParse(event.payload)
        if (!parsed.success) return
        const queryKey =
          parsed.data.conversation_type === 'topic'
            ? chatKeys.topics(projectId)
            : chatKeys.dms(projectId)
        void queryClient.invalidateQueries({ queryKey })
      }
    })

    const unsubscribeReconnect = realtimeClient.onReconnect(() => {
      catchUpAbortRef.current?.abort()
      const controller = new AbortController()
      catchUpAbortRef.current = controller
      void (async () => {
        const active = activeRef.current
        if (active) {
          const key = conversationKey(active.conversationType, active.conversationId)
          const cursor = lastSyncedSeqRef.current.get(key) ?? 0
          try {
            const missed = await chatApi.fetchAllMessagesSince(
              projectId,
              active.conversationType,
              active.conversationId,
              cursor,
              controller.signal,
            )
            const currentActive = activeRef.current
            if (
              controller.signal.aborted ||
              getSessionTokens() === null ||
              !currentActive ||
              currentActive.conversationType !== active.conversationType ||
              currentActive.conversationId !== active.conversationId
            ) {
              return
            }
            let nextCursor = cursor
            for (const message of missed) {
              upsertMessageInCache(
                queryClient,
                projectId,
                active.conversationType,
                active.conversationId,
                message,
              )
              updateConversationSummariesForMessage(queryClient, projectId, message)
              nextCursor = Math.max(nextCursor, message.seq)
            }
            if (nextCursor > cursor) lastSyncedSeqRef.current.set(key, nextCursor)
          } catch {
            // Best-effort catch-up; list invalidation below reconciles summaries.
          }
        }
        if (controller.signal.aborted || getSessionTokens() === null) return
        try {
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: chatKeys.topics(projectId) }),
            queryClient.invalidateQueries({ queryKey: chatKeys.dms(projectId) }),
            queryClient.invalidateQueries({ queryKey: chatKeys.pinnedMessagesPrefix(projectId) }),
            queryClient.invalidateQueries({ queryKey: runsKeys.all, refetchType: 'all' }),
          ])
        } catch {
          // Reconnect reconciliation is best effort.
        }
      })()
    })

    return () => {
      catchUpAbortRef.current?.abort()
      catchUpAbortRef.current = null
      for (const timer of pendingDelayedInvalidations) clearTimeout(timer)
      pendingDelayedInvalidations.clear()
      unsubscribeCache()
      unsubscribeEvents()
      unsubscribeReconnect()
    }
  }, [projectId, queryClient])
}
