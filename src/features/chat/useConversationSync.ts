import { type InfiniteData, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { type ChatMessage, chatApi, chatKeys, mergeMessages } from '@/entities/chat'
import {
  agentPlanSchema,
  agentRunSchema,
  runBucketKey,
  runsApi,
  useAgentRunsStore,
} from '@/entities/runs'
import type { PagedResult } from '@/shared/api/http'
import { realtimeClient } from '@/shared/api/ws'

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
  const seqRef = useRef(latestSequence)
  seqRef.current = latestSequence

  useEffect(() => {
    if (!projectId || !conversationId) return
    const key = runBucketKey(projectId, conversationId)
    const abort = new AbortController()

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
      const afterSeq = seqRef.current
      if (afterSeq <= 0) {
        void queryClient.invalidateQueries({
          queryKey: chatKeys.messages(projectId, kind, conversationId),
        })
        return
      }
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
      }
    }

    void loadRunsAndPlans()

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

    return () => {
      abort.abort()
      unsubFrame()
      unsubReconnect()
    }
  }, [projectId, kind, conversationId, queryClient, setSnapshots, upsertRun, upsertPlan])
}
