import { type InfiniteData, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { type ChatMessage, chatApi, chatKeys, mergeMessages } from '@/entities/chat'
import {
  agentPlanSchema,
  agentRunSchema,
  isRunActive,
  runBucketKey,
  runsApi,
  useAgentRunsStore,
} from '@/entities/runs'
import type { PagedResult } from '@/shared/api/http'
import { realtimeClient, useRealtimeStatus } from '@/shared/api/ws'

const FALLBACK_POLL_INTERVAL_MS = 1500
const MAX_CATCHUP_PAGES = 20

export function useConversationSync(
  projectId: string,
  kind: 'topic' | 'dm',
  conversationId: string,
  historyLoaded: boolean,
  initialHistorySequence: number,
) {
  const queryClient = useQueryClient()
  const mergeRunsSnapshot = useAgentRunsStore((s) => s.mergeRunsSnapshot)
  const mergePlansSnapshot = useAgentRunsStore((s) => s.mergePlansSnapshot)
  const upsertRun = useAgentRunsStore((s) => s.upsertRun)
  const upsertPlan = useAgentRunsStore((s) => s.upsertPlan)
  const realtimeStatus = useRealtimeStatus()

  const syncedSeqRef = useRef<number | null>(null)
  const triggerCatchUpRef = useRef<((targetSeq?: number) => void) | null>(null)
  const lastConvKeyRef = useRef('')

  const convKey = `${projectId}:${kind}:${conversationId}`
  if (lastConvKeyRef.current !== convKey) {
    lastConvKeyRef.current = convKey
    syncedSeqRef.current = null
  }

  useEffect(() => {
    if (!historyLoaded) return
    if (syncedSeqRef.current === null) {
      syncedSeqRef.current = initialHistorySequence
      triggerCatchUpRef.current?.()
    }
  }, [historyLoaded, initialHistorySequence])

  useEffect(() => {
    if (!projectId || !conversationId) return
    const key = runBucketKey(projectId, conversationId)
    const abort = new AbortController()
    let catchUpInFlight = false
    let catchUpQueued = false
    let pendingTargetSeq = 0

    async function loadRunsAndPlans() {
      const [runsRes, plansRes] = await Promise.allSettled([
        runsApi.listRuns(projectId, conversationId, { limit: 20 }, abort.signal),
        runsApi.listPlans(projectId, conversationId, abort.signal),
      ])
      if (abort.signal.aborted) return
      if (runsRes.status === 'fulfilled') {
        mergeRunsSnapshot(key, runsRes.value)
      }
      if (plansRes.status === 'fulfilled') {
        mergePlansSnapshot(key, plansRes.value)
      }
    }

    async function catchUpMessages(targetSeq?: number) {
      if (abort.signal.aborted) return
      if (typeof targetSeq === 'number' && targetSeq > pendingTargetSeq) {
        pendingTargetSeq = targetSeq
      }
      if (syncedSeqRef.current === null) {
        catchUpQueued = true
        return
      }
      if (catchUpInFlight) {
        catchUpQueued = true
        return
      }

      catchUpInFlight = true
      catchUpQueued = false
      try {
        for (let pageIndex = 0; pageIndex < MAX_CATCHUP_PAGES; pageIndex += 1) {
          if (abort.signal.aborted) return
          const cursor: number | null = syncedSeqRef.current
          if (cursor === null) return

          const slice =
            kind === 'topic'
              ? await chatApi.incrementalTopicMessages(
                  projectId,
                  conversationId,
                  cursor,
                  abort.signal,
                  100,
                )
              : await chatApi.incrementalDirectMessages(
                  projectId,
                  conversationId,
                  cursor,
                  abort.signal,
                  100,
                )

          if (abort.signal.aborted) return
          if (slice.data.length === 0) break

          queryClient.setQueryData<InfiniteData<PagedResult<ChatMessage>, string | undefined>>(
            chatKeys.messages(projectId, kind, conversationId),
            (prev) => mergeMessages(prev, slice.data),
          )

          let maxSeq: number = cursor
          for (const msg of slice.data) {
            if (typeof msg.sequence === 'number' && msg.sequence > maxSeq) {
              maxSeq = msg.sequence
            }
          }
          if (maxSeq <= cursor) break
          syncedSeqRef.current = maxSeq

          if (!slice.page.hasMore) break
        }
      } catch {
        // fallback handled by next reconnect or poll
      } finally {
        catchUpInFlight = false
        const currentSynced = syncedSeqRef.current
        const needsAnotherPass =
          !abort.signal.aborted &&
          currentSynced !== null &&
          (catchUpQueued || pendingTargetSeq > currentSynced)
        if (needsAnotherPass) {
          catchUpQueued = false
          void catchUpMessages()
        }
      }
    }

    triggerCatchUpRef.current = (targetSeq?: number) => {
      void catchUpMessages(targetSeq)
    }

    void loadRunsAndPlans()
    if (syncedSeqRef.current !== null) {
      void catchUpMessages()
    }

    const unsubFrame = realtimeClient.onFrame((frame) => {
      if (frame.scope !== 'project' || frame.projectId !== projectId) return
      const frameTopicId =
        frame.topicId || (typeof frame.payload.topicId === 'string' ? frame.payload.topicId : null)

      if (frame.type.startsWith('topic.')) {
        void queryClient.invalidateQueries({ queryKey: chatKeys.topics(projectId) })
        if (frame.type === 'topic.member.updated' && frameTopicId === conversationId) {
          void queryClient.invalidateQueries({
            queryKey: chatKeys.topicMembers(projectId, conversationId),
          })
        }
        return
      }

      if (frameTopicId !== conversationId) {
        if (frame.type === 'message.created' || frame.type === 'message.updated') {
          void queryClient.invalidateQueries({ queryKey: chatKeys.topics(projectId) })
          void queryClient.invalidateQueries({ queryKey: chatKeys.dms(projectId) })
        }
        return
      }

      if (frame.type === 'message.created' || frame.type === 'message.updated') {
        void queryClient.invalidateQueries({ queryKey: chatKeys.topics(projectId) })
        void queryClient.invalidateQueries({ queryKey: chatKeys.dms(projectId) })
        const seq = typeof frame.payload.sequence === 'number' ? frame.payload.sequence : undefined
        void catchUpMessages(seq)
        return
      }

      if (frame.type.startsWith('agent-run.')) {
        const parsed = agentRunSchema.safeParse({
          ...frame.payload,
          projectId,
          topicId: conversationId,
        })
        if (parsed.success) {
          upsertRun(key, parsed.data)
          if (!isRunActive(parsed.data.status)) {
            void catchUpMessages()
          }
        } else {
          void loadRunsAndPlans()
        }
        return
      }

      if (frame.type.startsWith('agent-plan.')) {
        const parsed = agentPlanSchema.safeParse({
          ...frame.payload,
          projectId,
          topicId: conversationId,
        })
        if (parsed.success) {
          upsertPlan(key, parsed.data)
        } else {
          void loadRunsAndPlans()
        }
      }
    })

    const unsubReconnect = realtimeClient.onReconnect(() => {
      void loadRunsAndPlans()
      void catchUpMessages()
    })

    const pollTimer =
      realtimeStatus === 'connected'
        ? null
        : setInterval(() => {
            void loadRunsAndPlans()
            if (syncedSeqRef.current !== null) {
              void catchUpMessages()
            }
          }, FALLBACK_POLL_INTERVAL_MS)

    return () => {
      triggerCatchUpRef.current = null
      abort.abort()
      unsubFrame()
      unsubReconnect()
      if (pollTimer !== null) clearInterval(pollTimer)
    }
  }, [
    projectId,
    kind,
    conversationId,
    realtimeStatus,
    queryClient,
    mergeRunsSnapshot,
    mergePlansSnapshot,
    upsertRun,
    upsertPlan,
  ])
}
