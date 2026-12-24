import { type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getSessionEpoch } from '@/shared/api/http'
import { chatApi } from './api'
import type {
  ConversationType,
  DirectConversation,
  Message,
  ReadCursor,
  Topic,
  TopicMembers,
} from './schemas'

export const chatKeys = {
  all: ['chat'] as const,
  topics: (projectId: string) => ['chat', 'topics', projectId] as const,
  dms: (projectId: string) => ['chat', 'dms', projectId] as const,
  topicMembers: (projectId: string, topicId: string) =>
    ['chat', 'topic-members', projectId, topicId] as const,
  messages: (projectId: string, conversationType: ConversationType, conversationId: string) =>
    ['chat', 'messages', projectId, conversationType, conversationId] as const,
  pinnedMessages: (projectId: string, conversationType: ConversationType, conversationId: string) =>
    ['chat', 'pinned-messages', projectId, conversationType, conversationId] as const,
  pinnedMessagesPrefix: (projectId: string) => ['chat', 'pinned-messages', projectId] as const,
}

function mergeMessages(current: readonly Message[], incoming: readonly Message[]): Message[] {
  const byId = new Map<string, Message>()
  for (const message of current) byId.set(message.id, message)
  for (const message of incoming) byId.set(message.id, message)
  return [...byId.values()].sort((a, b) => a.seq - b.seq || a.id.localeCompare(b.id))
}

function makeMessagePreview(content: string): string {
  const trimmed = content.trim()
  if (!trimmed) return ''
  return Array.from(trimmed).slice(0, 120).join('')
}

function updateExistingMessagesCache(
  queryClient: QueryClient,
  queryKey: readonly unknown[],
  updater: (current: Message[]) => Message[],
): Message[] | undefined {
  const current = queryClient.getQueryData<Message[]>(queryKey)
  if (!Array.isArray(current)) return undefined
  const next = updater(current)
  queryClient.setQueryData<Message[]>(queryKey, next)
  return next
}

export function upsertMessageInCache(
  queryClient: QueryClient,
  projectId: string,
  conversationType: ConversationType,
  conversationId: string,
  message: Message,
): void {
  updateExistingMessagesCache(
    queryClient,
    chatKeys.messages(projectId, conversationType, conversationId),
    (current) => mergeMessages(current, [message]),
  )
}

export interface MessageSummaryUpdateOptions {
  incrementUnread?: boolean
  incrementMention?: boolean
}

export function updateConversationSummariesForMessage(
  queryClient: QueryClient,
  projectId: string,
  message: Message,
  options: MessageSummaryUpdateOptions = {},
): void {
  const preview = makeMessagePreview(message.content)
  if (message.conversation_type === 'topic') {
    queryClient.setQueryData<Topic[]>(chatKeys.topics(projectId), (current) => {
      if (!current) return current
      return current.map((topic) => {
        if (topic.id !== message.conversation_id) return topic
        if (message.seq <= topic.latest_message_seq) return topic
        return {
          ...topic,
          latest_message_seq: message.seq,
          latest_message_preview: preview,
          latest_activity_at: message.created_at,
          unread_count: topic.unread_count + (options.incrementUnread ? 1 : 0),
          unread_mention_count:
            topic.unread_mention_count +
            (options.incrementUnread && options.incrementMention ? 1 : 0),
        }
      })
    })
    return
  }

  queryClient.setQueryData<DirectConversation[]>(chatKeys.dms(projectId), (current) => {
    if (!current) return current
    return current.map((dm) => {
      if (dm.id !== message.conversation_id) return dm
      if (message.seq <= dm.latest_message_seq) return dm
      return {
        ...dm,
        latest_message_seq: message.seq,
        latest_message_preview: preview,
        latest_activity_at: message.created_at,
        unread_count: dm.unread_count + (options.incrementUnread ? 1 : 0),
      }
    })
  })
}

export function applyReadCursorInCache(
  queryClient: QueryClient,
  projectId: string,
  cursor: ReadCursor,
): void {
  if (cursor.conversation_type === 'topic') {
    queryClient.setQueryData<Topic[]>(chatKeys.topics(projectId), (current) => {
      if (!current) return current
      return current.map((topic) => {
        if (topic.id !== cursor.conversation_id) return topic
        const lastReadSeq = Math.max(topic.last_read_seq, cursor.last_read_seq)
        return {
          ...topic,
          last_read_seq: lastReadSeq,
          unread_count: Math.max(0, topic.latest_message_seq - lastReadSeq),
          unread_mention_count:
            lastReadSeq >= topic.latest_message_seq ? 0 : topic.unread_mention_count,
        }
      })
    })
    return
  }

  queryClient.setQueryData<DirectConversation[]>(chatKeys.dms(projectId), (current) => {
    if (!current) return current
    return current.map((dm) => {
      if (dm.id !== cursor.conversation_id) return dm
      const lastReadSeq = Math.max(dm.last_read_seq, cursor.last_read_seq)
      return {
        ...dm,
        last_read_seq: lastReadSeq,
        unread_count: Math.max(0, dm.latest_message_seq - lastReadSeq),
      }
    })
  })
}

export function applyMessagePinStateInCache(
  queryClient: QueryClient,
  projectId: string,
  conversationType: ConversationType,
  conversationId: string,
  messageId: string,
  pinnedAt: string | null,
  pinnedBy?: string,
): void {
  const updateMessage = (message: Message): Message =>
    message.id === messageId ? { ...message, pinned_at: pinnedAt, pinned_by: pinnedBy } : message
  let updated: Message | undefined
  updateExistingMessagesCache(
    queryClient,
    chatKeys.messages(projectId, conversationType, conversationId),
    (current) =>
      current.map((message) => {
        if (message.id !== messageId) return message
        const next = updateMessage(message)
        updated = next
        return next
      }),
  )
  const pinnedKey = chatKeys.pinnedMessages(projectId, conversationType, conversationId)
  if (pinnedAt) {
    updateExistingMessagesCache(queryClient, pinnedKey, (current) => {
      if (current.some((message) => message.id === messageId)) {
        return current.map(updateMessage)
      }
      return updated ? mergeMessages(current, [updated]) : current
    })
  } else {
    updateExistingMessagesCache(queryClient, pinnedKey, (current) =>
      current.filter((message) => message.id !== messageId),
    )
  }
}

export function applyMessagePinInCache(
  queryClient: QueryClient,
  projectId: string,
  message: Message,
): void {
  upsertMessageInCache(
    queryClient,
    projectId,
    message.conversation_type,
    message.conversation_id,
    message,
  )
  const pinnedKey = chatKeys.pinnedMessages(
    projectId,
    message.conversation_type,
    message.conversation_id,
  )
  updateExistingMessagesCache(queryClient, pinnedKey, (current) => {
    if (message.pinned_at) return mergeMessages(current, [message])
    return current.filter((item) => item.id !== message.id)
  })
}

export function useTopicsQuery(projectId: string) {
  return useQuery<Topic[]>({
    queryKey: chatKeys.topics(projectId),
    queryFn: ({ signal }) => chatApi.listTopics(projectId, signal),
    enabled: Boolean(projectId),
    retry: false,
    staleTime: 30_000,
  })
}

export function useCreateTopicMutation(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: Parameters<typeof chatApi.createTopic>[1]) =>
      chatApi.createTopic(projectId, input),
    onSuccess: (topic) => {
      queryClient.setQueryData<Topic[]>(chatKeys.topics(projectId), (current) => {
        if (!current) return [topic]
        const withoutDuplicate = current.filter((item) => item.id !== topic.id)
        return [...withoutDuplicate, topic]
      })
    },
  })
}

export function useRenameTopicMutation(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { topicId: string; name: string }) =>
      chatApi.renameTopic(projectId, input.topicId, input.name),
    onSuccess: (topic) => {
      queryClient.setQueryData<Topic[]>(chatKeys.topics(projectId), (current) => {
        if (!current) return current
        return current.map((item) =>
          item.id === topic.id ? { ...item, ...topic, pinned: item.pinned } : item,
        )
      })
    },
  })
}

export function usePinTopicMutation(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { topicId: string; pinned: boolean }) =>
      chatApi.pinTopic(projectId, input.topicId, input.pinned),
    onSuccess: (result) => {
      queryClient.setQueryData<Topic[]>(chatKeys.topics(projectId), (current) => {
        if (!current) return current
        return current.map((topic) =>
          topic.id === result.topic_id ? { ...topic, pinned: result.pinned } : topic,
        )
      })
    },
  })
}

export function useTopicMembersQuery(projectId: string, topicId: string, enabled = true) {
  return useQuery<TopicMembers>({
    queryKey: chatKeys.topicMembers(projectId, topicId),
    queryFn: ({ signal }) => chatApi.listTopicMembers(projectId, topicId, signal),
    enabled: Boolean(projectId) && Boolean(topicId) && enabled,
    retry: false,
    staleTime: 30_000,
  })
}

export function useAddTopicMemberMutation(projectId: string, topicId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (userId: string) => chatApi.addTopicMember(projectId, topicId, userId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: chatKeys.topicMembers(projectId, topicId) })
    },
  })
}

export function useDMsQuery(projectId: string) {
  return useQuery<DirectConversation[]>({
    queryKey: chatKeys.dms(projectId),
    queryFn: ({ signal }) => chatApi.listDMs(projectId, signal),
    enabled: Boolean(projectId),
    retry: false,
    staleTime: 30_000,
  })
}

export function useOpenDMMutation(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: Parameters<typeof chatApi.openDM>[1]) => chatApi.openDM(projectId, input),
    onSuccess: (dm) => {
      queryClient.setQueryData<DirectConversation[]>(chatKeys.dms(projectId), (current) => {
        if (!current) return [dm]
        const withoutDuplicate = current.filter((item) => item.id !== dm.id)
        return [...withoutDuplicate, dm]
      })
    },
  })
}

export function useMessagesQuery(
  projectId: string,
  conversationType: ConversationType,
  conversationId: string,
  enabled = true,
) {
  return useQuery<Message[]>({
    queryKey: chatKeys.messages(projectId, conversationType, conversationId),
    queryFn: ({ signal }) =>
      chatApi.fetchAllMessagesSince(projectId, conversationType, conversationId, 0, signal),
    enabled: Boolean(projectId) && Boolean(conversationId) && enabled,
    retry: false,
    staleTime: 30_000,
  })
}

export function usePinnedMessagesQuery(
  projectId: string,
  conversationType: ConversationType,
  conversationId: string,
  enabled = true,
) {
  return useQuery<Message[]>({
    queryKey: chatKeys.pinnedMessages(projectId, conversationType, conversationId),
    queryFn: ({ signal }) =>
      chatApi.listMessages(
        projectId,
        conversationType,
        conversationId,
        { pinned_only: true },
        signal,
      ),
    enabled: Boolean(projectId) && Boolean(conversationId) && enabled,
    retry: false,
    staleTime: 30_000,
  })
}

interface SendMessageContext {
  initiatingEpoch: number
}

export function useSendMessageMutation(
  projectId: string,
  conversationType: ConversationType,
  conversationId: string,
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: Parameters<typeof chatApi.sendMessage>[3]) =>
      chatApi.sendMessage(projectId, conversationType, conversationId, input),
    onMutate: (): SendMessageContext => ({
      initiatingEpoch: getSessionEpoch(),
    }),
    onSuccess: (result, _input, context) => {
      if (!context || getSessionEpoch() !== context.initiatingEpoch) return
      upsertMessageInCache(queryClient, projectId, conversationType, conversationId, result.message)
      updateConversationSummariesForMessage(queryClient, projectId, result.message)
      applyReadCursorInCache(queryClient, projectId, {
        conversation_type: conversationType,
        conversation_id: conversationId,
        last_read_seq: result.message.seq,
      })
    },
  })
}

export function useMarkReadMutation(
  projectId: string,
  conversationType: ConversationType,
  conversationId: string,
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (lastReadMessageId: string) =>
      chatApi.markRead(projectId, conversationType, conversationId, lastReadMessageId),
    onSuccess: (cursor) => {
      applyReadCursorInCache(queryClient, projectId, cursor)
    },
  })
}

export function usePinMessageMutation(
  projectId: string,
  conversationType: ConversationType,
  conversationId: string,
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (messageId: string) =>
      chatApi.pinMessage(projectId, conversationType, conversationId, messageId),
    onSuccess: (message) => {
      applyMessagePinInCache(queryClient, projectId, message)
    },
  })
}

export function useUnpinMessageMutation(
  projectId: string,
  conversationType: ConversationType,
  conversationId: string,
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (messageId: string) =>
      chatApi.unpinMessage(projectId, conversationType, conversationId, messageId),
    onSuccess: (message) => {
      applyMessagePinInCache(queryClient, projectId, message)
    },
  })
}
