import {
  type InfiniteData,
  queryOptions,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import type { PagedResult } from '@/shared/api/http'
import { chatApi } from './api'
import type { ChatMessage, SendMessagePayload } from './schemas'

export const chatKeys = {
  topics: (projectId: string) => ['chat', projectId, 'topics'] as const,
  topicMembers: (projectId: string, topicId: string) =>
    ['chat', projectId, 'topics', topicId, 'members'] as const,
  dms: (projectId: string) => ['chat', projectId, 'dms'] as const,
  messages: (projectId: string, kind: 'topic' | 'dm', conversationId: string) =>
    ['chat', projectId, kind, conversationId, 'messages'] as const,
}

export const topicsQueryOptions = (projectId: string) =>
  queryOptions({
    queryKey: chatKeys.topics(projectId),
    queryFn: ({ signal }) => chatApi.listTopics(projectId, signal),
    enabled: Boolean(projectId),
  })

export const dmsQueryOptions = (projectId: string) =>
  queryOptions({
    queryKey: chatKeys.dms(projectId),
    queryFn: ({ signal }) => chatApi.listDirectConversations(projectId, signal),
    enabled: Boolean(projectId),
  })

export function useTopicsQuery(projectId: string) {
  return useQuery(topicsQueryOptions(projectId))
}

export function useDirectConversationsQuery(projectId: string) {
  return useQuery(dmsQueryOptions(projectId))
}

export function useTopicMembersQuery(projectId: string, topicId: string, enabled = true) {
  return useQuery({
    queryKey: chatKeys.topicMembers(projectId, topicId),
    queryFn: ({ signal }) => chatApi.listTopicMembers(projectId, topicId, signal),
    enabled: Boolean(projectId && topicId && enabled),
  })
}

export function mergeMessages(
  current: InfiniteData<PagedResult<ChatMessage>, string | undefined> | undefined,
  incoming: ChatMessage[],
): InfiniteData<PagedResult<ChatMessage>, string | undefined> | undefined {
  if (!current || incoming.length === 0) return current
  const firstPage = current.pages[0]
  if (!firstPage) return current

  const byId = new Map<string, ChatMessage>()
  for (const page of current.pages) {
    for (const msg of page.data) byId.set(msg.id, msg)
  }

  const additions: ChatMessage[] = []
  for (const msg of incoming) {
    const existing = byId.get(msg.id)
    if (existing) {
      byId.set(msg.id, msg)
    } else {
      additions.push(msg)
    }
  }

  if (additions.length === 0) {
    return {
      ...current,
      pages: current.pages.map((page) => ({
        ...page,
        data: page.data.map((m) => byId.get(m.id) ?? m),
      })),
    }
  }

  return {
    ...current,
    pages: [{ ...firstPage, data: [...firstPage.data, ...additions] }, ...current.pages.slice(1)],
  }
}

export function useConversationMessagesQuery(
  projectId: string,
  kind: 'topic' | 'dm',
  conversationId: string,
) {
  return useInfiniteQuery({
    queryKey: chatKeys.messages(projectId, kind, conversationId),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      kind === 'topic'
        ? chatApi.listTopicMessages(
            projectId,
            conversationId,
            { cursor: pageParam, limit: 50 },
            signal,
          )
        : chatApi.listDirectMessages(
            projectId,
            conversationId,
            { cursor: pageParam, limit: 50 },
            signal,
          ),
    getNextPageParam: (lastPage) =>
      lastPage.page.hasMore && lastPage.page.nextCursor ? lastPage.page.nextCursor : undefined,
    enabled: Boolean(projectId && conversationId),
  })
}

export function useSendMessageMutation(
  projectId: string,
  kind: 'topic' | 'dm',
  conversationId: string,
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: SendMessagePayload) =>
      kind === 'topic'
        ? chatApi.sendTopicMessage(projectId, conversationId, payload)
        : chatApi.sendDirectMessage(projectId, conversationId, payload),
    onSuccess: (created) => {
      queryClient.setQueryData<InfiniteData<PagedResult<ChatMessage>, string | undefined>>(
        chatKeys.messages(projectId, kind, conversationId),
        (prev) => mergeMessages(prev, [created]),
      )
      void queryClient.invalidateQueries({
        queryKey: kind === 'topic' ? chatKeys.topics(projectId) : chatKeys.dms(projectId),
      })
    },
  })
}

export function usePinTopicMutation(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ topicId, pinned }: { topicId: string; pinned: boolean }) =>
      chatApi.pinTopic(projectId, topicId, pinned),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: chatKeys.topics(projectId) })
    },
  })
}

export function useCreateTopicMutation(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { title: string; userIds?: string[]; agentIds?: string[] }) =>
      chatApi.createTopic(projectId, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: chatKeys.topics(projectId) })
    },
  })
}

export function useRenameTopicMutation(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ topicId, title }: { topicId: string; title: string }) =>
      chatApi.renameTopic(projectId, topicId, title),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: chatKeys.topics(projectId) })
    },
  })
}

export function useOpenDirectConversationMutation(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ peerType, peerId }: { peerType: 'USER' | 'AGENT'; peerId: string }) =>
      chatApi.openDirectConversation(projectId, peerType, peerId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: chatKeys.dms(projectId) })
    },
  })
}
