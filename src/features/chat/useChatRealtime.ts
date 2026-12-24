import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { z } from 'zod'
import {
  applyMessagePinInCache,
  applyMessagePinStateInCache,
  applyReadCursorInCache,
  type ConversationType,
  chatApi,
  chatKeys,
  conversationTypeSchema,
  type DirectConversation,
  type Message,
  messageSchema,
  readCursorSchema,
  type Topic,
  updateConversationSummariesForMessage,
  upsertMessageInCache,
} from '@/entities/chat'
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

export function useChatRealtime({
  projectId,
  activeConversation,
  currentUserId,
}: UseChatRealtimeOptions): void {
  const queryClient = useQueryClient()
  const activeRef = useRef(activeConversation)
  const currentUserIdRef = useRef(currentUserId)
  activeRef.current = activeConversation
  currentUserIdRef.current = currentUserId

  useEffect(() => {
    if (!projectId) return

    const unsubscribeEvents = realtimeClient.onEvent((event) => {
      if (event.project_id && event.project_id !== projectId) return

      if (event.type === 'message.created') {
        const parsed = messageSchema.safeParse(event.payload)
        if (!parsed.success) return
        const message = parsed.data
        if (message.project_id !== projectId) return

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
        const active = activeRef.current
        const isActiveConversation =
          active !== null &&
          active.conversationType === message.conversation_type &&
          active.conversationId === message.conversation_id
        updateConversationSummariesForMessage(queryClient, projectId, message, {
          incrementUnread: !ownMessage,
          incrementMention: !ownMessage && mentionsCurrentUser,
          skipPreview: isActiveConversation,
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
        applyReadCursorInCache(queryClient, projectId, parsed.data)
      }
    })

    const unsubscribeReconnect = realtimeClient.onReconnect(() => {
      void (async () => {
        const active = activeRef.current
        if (active) {
          const cached =
            queryClient.getQueryData<Message[]>(
              chatKeys.messages(projectId, active.conversationType, active.conversationId),
            ) ?? []
          const latestSeq = cached.reduce((max, message) => Math.max(max, message.seq), 0)
          try {
            const missed = await chatApi.listMessages(
              projectId,
              active.conversationType,
              active.conversationId,
              { after_seq: latestSeq },
            )
            for (const message of missed) {
              upsertMessageInCache(
                queryClient,
                projectId,
                active.conversationType,
                active.conversationId,
                message,
              )
              updateConversationSummariesForMessage(queryClient, projectId, message)
            }
          } catch {
            // Best-effort catch-up; list invalidation below reconciles summaries.
          }
        }
        try {
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: chatKeys.topics(projectId) }),
            queryClient.invalidateQueries({ queryKey: chatKeys.dms(projectId) }),
          ])
        } catch {
          // Reconnect reconciliation is best effort.
        }
      })()
    })

    return () => {
      unsubscribeEvents()
      unsubscribeReconnect()
    }
  }, [projectId, queryClient])
}
