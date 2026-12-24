import { apiRequest } from '@/shared/api/http'
import {
  type ConversationType,
  directConversationSchema,
  dmsResponseSchema,
  type Message,
  messageSchema,
  messagesResponseSchema,
  readCursorSchema,
  sendMessageResultSchema,
  topicMembersSchema,
  topicPinSchema,
  topicSchema,
  topicsResponseSchema,
} from './schemas'

export interface CreateTopicInput {
  name: string
  is_restricted?: boolean
  member_user_ids?: string[]
  agent_ids?: string[]
}

export interface OpenDMInput {
  peer_user_id?: string
  peer_agent_id?: string
}

export interface ListMessagesOptions {
  after_seq?: number
  before_seq?: number
  limit?: number
  pinned_only?: boolean
}

export interface SendMessageInput {
  content: string
  client_message_id?: string
  reply_to_id?: string
  mentioned_user_ids?: string[]
  admin_confirmed?: boolean
}

function projectPath(projectId: string): string {
  return `/api/v1/projects/${encodeURIComponent(projectId)}`
}

function conversationPath(
  projectId: string,
  conversationType: ConversationType,
  conversationId: string,
): string {
  return `${projectPath(projectId)}/conversations/${conversationType}/${encodeURIComponent(conversationId)}`
}

export function generateClientMessageId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  const random = Math.random().toString(36).slice(2, 12)
  return `cmid-${Date.now().toString(36)}-${random}`
}

const MESSAGES_PAGE_LIMIT = 200
const MESSAGES_MAX_PAGES = 25

function throwIfAborted(signal?: AbortSignal): void {
  if (!signal?.aborted) return
  if (typeof DOMException !== 'undefined') {
    throw new DOMException('The operation was aborted.', 'AbortError')
  }
  const error = new Error('The operation was aborted.')
  error.name = 'AbortError'
  throw error
}

async function listTopics(projectId: string, signal?: AbortSignal) {
  const payload = await apiRequest<unknown>(`${projectPath(projectId)}/topics`, { signal })
  return topicsResponseSchema.parse(payload).topics
}

async function createTopic(projectId: string, input: CreateTopicInput) {
  const payload = await apiRequest<unknown>(`${projectPath(projectId)}/topics`, {
    method: 'POST',
    body: {
      name: input.name,
      is_restricted: input.is_restricted ?? false,
      member_user_ids: input.member_user_ids ?? [],
      agent_ids: input.agent_ids ?? [],
    },
  })
  return topicSchema.parse(payload)
}

async function renameTopic(projectId: string, topicId: string, name: string) {
  const payload = await apiRequest<unknown>(
    `${projectPath(projectId)}/topics/${encodeURIComponent(topicId)}`,
    {
      method: 'PATCH',
      body: { name },
    },
  )
  return topicSchema.parse(payload)
}

async function pinTopic(projectId: string, topicId: string, pinned: boolean) {
  const payload = await apiRequest<unknown>(
    `${projectPath(projectId)}/topics/${encodeURIComponent(topicId)}/pin`,
    {
      method: 'PUT',
      body: { pinned },
    },
  )
  return topicPinSchema.parse(payload)
}

async function listTopicMembers(projectId: string, topicId: string, signal?: AbortSignal) {
  const payload = await apiRequest<unknown>(
    `${projectPath(projectId)}/topics/${encodeURIComponent(topicId)}/members`,
    { signal },
  )
  return topicMembersSchema.parse(payload)
}

async function addTopicMember(projectId: string, topicId: string, userId: string): Promise<void> {
  await apiRequest<void>(
    `${projectPath(projectId)}/topics/${encodeURIComponent(topicId)}/members`,
    {
      method: 'POST',
      body: { user_id: userId },
    },
  )
}

async function listDMs(projectId: string, signal?: AbortSignal) {
  const payload = await apiRequest<unknown>(`${projectPath(projectId)}/dms`, { signal })
  return dmsResponseSchema.parse(payload).dms
}

async function openDM(projectId: string, input: OpenDMInput) {
  const body: Record<string, string> = {}
  if (input.peer_user_id) body.peer_user_id = input.peer_user_id
  if (input.peer_agent_id) body.peer_agent_id = input.peer_agent_id
  const payload = await apiRequest<unknown>(`${projectPath(projectId)}/dms`, {
    method: 'POST',
    body,
  })
  return directConversationSchema.parse(payload)
}

async function listMessages(
  projectId: string,
  conversationType: ConversationType,
  conversationId: string,
  options: ListMessagesOptions = {},
  signal?: AbortSignal,
) {
  const params = new URLSearchParams()
  if (options.after_seq !== undefined) params.set('after_seq', String(options.after_seq))
  if (options.before_seq !== undefined) params.set('before_seq', String(options.before_seq))
  if (options.limit !== undefined) params.set('limit', String(options.limit))
  if (options.pinned_only !== undefined) params.set('pinned_only', String(options.pinned_only))
  const query = params.toString()
  const payload = await apiRequest<unknown>(
    `${conversationPath(projectId, conversationType, conversationId)}/messages${query ? `?${query}` : ''}`,
    { signal },
  )
  return messagesResponseSchema.parse(payload).messages
}

async function fetchAllMessagesSince(
  projectId: string,
  conversationType: ConversationType,
  conversationId: string,
  afterSeq = 0,
  signal?: AbortSignal,
): Promise<Message[]> {
  const all: Message[] = []
  let cursor = afterSeq
  for (let page = 0; page < MESSAGES_MAX_PAGES; page += 1) {
    throwIfAborted(signal)
    const messages = await listMessages(
      projectId,
      conversationType,
      conversationId,
      { after_seq: cursor, limit: MESSAGES_PAGE_LIMIT },
      signal,
    )
    throwIfAborted(signal)
    if (messages.length === 0) break
    all.push(...messages)
    const nextCursor = messages.reduce((max, message) => Math.max(max, message.seq), cursor)
    if (messages.length < MESSAGES_PAGE_LIMIT) break
    if (nextCursor <= cursor) break
    cursor = nextCursor
  }
  return all
}

async function sendMessage(
  projectId: string,
  conversationType: ConversationType,
  conversationId: string,
  input: SendMessageInput,
) {
  const clientMessageId = input.client_message_id?.trim() || generateClientMessageId()
  const body: Record<string, unknown> = {
    content: input.content,
    client_message_id: clientMessageId,
  }
  if (input.reply_to_id) body.reply_to_id = input.reply_to_id
  if (input.mentioned_user_ids && input.mentioned_user_ids.length > 0) {
    body.mentioned_user_ids = input.mentioned_user_ids
  }
  if (input.admin_confirmed !== undefined) body.admin_confirmed = input.admin_confirmed

  const payload = await apiRequest<unknown>(
    `${conversationPath(projectId, conversationType, conversationId)}/messages`,
    {
      method: 'POST',
      body,
    },
  )
  return sendMessageResultSchema.parse(payload)
}

async function markRead(
  projectId: string,
  conversationType: ConversationType,
  conversationId: string,
  lastReadMessageId: string,
) {
  const payload = await apiRequest<unknown>(
    `${conversationPath(projectId, conversationType, conversationId)}/read`,
    {
      method: 'PUT',
      body: { last_read_message_id: lastReadMessageId },
    },
  )
  return readCursorSchema.parse(payload)
}

async function pinMessage(
  projectId: string,
  conversationType: ConversationType,
  conversationId: string,
  messageId: string,
) {
  const payload = await apiRequest<unknown>(
    `${conversationPath(projectId, conversationType, conversationId)}/messages/${encodeURIComponent(messageId)}/pin`,
    { method: 'PUT' },
  )
  return messageSchema.parse(payload)
}

async function unpinMessage(
  projectId: string,
  conversationType: ConversationType,
  conversationId: string,
  messageId: string,
) {
  const payload = await apiRequest<unknown>(
    `${conversationPath(projectId, conversationType, conversationId)}/messages/${encodeURIComponent(messageId)}/pin`,
    { method: 'DELETE' },
  )
  return messageSchema.parse(payload)
}

export const chatApi = {
  listTopics,
  createTopic,
  renameTopic,
  pinTopic,
  listTopicMembers,
  addTopicMember,
  listDMs,
  openDM,
  listMessages,
  fetchAllMessagesSince,
  sendMessage,
  markRead,
  pinMessage,
  unpinMessage,
}
