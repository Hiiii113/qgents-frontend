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

export function useConversationSync(
  projectId: string,
  kind: 'topic' | 'dm',
  conversationId: string,
  latestSequence: number,
) {
  const queryClient = useQueryClient()
  const setSnapshots = useAgentRunsStore((s) => s.setSnapshots)
  const upsertRun = useAgentRunsStore((s) => s.upsertRun)
  const upsertPlan = useAgentRunsStore((s) => s.upsertPlan)
  const realtimeStatus = useRealtimeStatus()
  const seqRef = useRef(latestSequence)
  seqRef.current = latestSequence

  useEffect(() => {
    if (!projectId || !conversationId) return
    const key = runBucketKey(projectId, conversationId)
    const abort = new AbortController()
    let catchUpInFlight = false

    async function loadRunsAndPlans() {
      const [runsRes, plansRes] = await Promise.allSettled([
        runsApi.listRuns(projectId, conversationId, { limit: 20 }, abort.signal),
        runsApi.listPlans(projectId, conversationId, abort.signal),
      ])
      if (abort.signal.aborted) return
      const runs = runsRes.status === 'fulfilled' ? runsRes.value : []
      const plans = plansRes.status === 'fulfilled' ? plansRes.value : []
      setSnapshots(key, runs, plans)
    }

    async function catchUpMessages() {
      if (catchUpInFlight || abort.signal.aborted) return
      const afterSeq = seqRef.current
      if (afterSeq <= 0) {
        void queryClient.invalidateQueries({
          queryKey: chatKeys.messages(projectId, kind, conversationId),
        })
        return
      }
      catchUpInFlight = true
      try {
        const delta =
          kind === 'topic'
            ? await chatApi.incrementalTopicMessages(
                projectId,
                conversationId,
                afterSeq,
                abort.signal,
              )
            : await chatApi.incrementalDirectMessages(
                projectId,
                conversationId,
                afterSeq,
                abort.signal,
              )
        if (abort.signal.aborted || delta.length === 0) return
        queryClient.setQueryData<InfiniteData<PagedResult<ChatMessage>, string | undefined>>(
          chatKeys.messages(projectId, kind, conversationId),
          (prev) => mergeMessages(prev, delta),
        )
      } catch {
        // fallback handled by next focus/reconnect
      } finally {
        catchUpInFlight = false
      }
    }

    void loadRunsAndPlans()
    if (seqRef.current > 0) {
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
        void catchUpMessages()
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
            if (seqRef.current > 0) {
              void catchUpMessages()
            }
          }, FALLBACK_POLL_INTERVAL_MS)

    return () => {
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
    setSnapshots,
    upsertRun,
    upsertPlan,
  ])
}
