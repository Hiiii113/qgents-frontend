import { request, requestPage } from './client'
import type { ChatTopic, ChatMember, ChatMessage, SendChatMessage } from '@/types/chat'

const groupPath = (projectId: string, topicId: string) =>
  `/projects/${encodeURIComponent(projectId)}/topics/${encodeURIComponent(topicId)}`

export const chatApi = {
  topics: (projectId: string) =>
    request<ChatTopic[]>(`/projects/${encodeURIComponent(projectId)}/topics`),
  createTopic: (
    projectId: string,
    body: { title: string; userIds: string[]; agentIds: string[] },
  ) =>
    request<ChatTopic>(`/projects/${encodeURIComponent(projectId)}/topics`, {
      method: 'POST',
      body,
    }),
  invite: (projectId: string, topicId: string, body: { userIds: string[]; agentIds: string[] }) =>
    request<ChatMember[]>(`${groupPath(projectId, topicId)}/members`, { method: 'POST', body }),
  members: (projectId: string, topicId: string) =>
    request<ChatMember[]>(`${groupPath(projectId, topicId)}/members`),
  messages(projectId: string, topicId: string, cursor?: string, signal?: AbortSignal) {
    const params = new URLSearchParams({ limit: '30' })
    if (cursor) params.set('cursor', cursor)
    return requestPage<ChatMessage>(`${groupPath(projectId, topicId)}/messages?${params}`, {
      signal,
    })
  },
  incremental(projectId: string, topicId: string, afterSequence: number, signal?: AbortSignal) {
    return requestPage<ChatMessage>(
      `${groupPath(projectId, topicId)}/messages/incremental?afterSequence=${afterSequence}&limit=100`,
      { signal },
    )
  },
  message: (projectId: string, topicId: string, messageId: string) =>
    request<ChatMessage>(
      `${groupPath(projectId, topicId)}/messages/${encodeURIComponent(messageId)}`,
    ),
  send: (projectId: string, topicId: string, body: SendChatMessage) =>
    request<ChatMessage>(`${groupPath(projectId, topicId)}/messages`, { method: 'POST', body }),
  cancel: (projectId: string, topicId: string, messageId: string) =>
    request<{ cancelledRuns: number }>(
      `${groupPath(projectId, topicId)}/messages/${encodeURIComponent(messageId)}/cancel-agent`,
      { method: 'POST' },
    ),
  cancelAgent: (projectId: string, topicId: string, agentId: string) =>
    request<{ cancelledRuns: number }>(
      `${groupPath(projectId, topicId)}/agents/${encodeURIComponent(agentId)}/cancel`,
      { method: 'POST' },
    ),
  read: (projectId: string, topicId: string) =>
    request<{ lastReadSequenceNo: number }>(`${groupPath(projectId, topicId)}/read`, {
      method: 'POST',
    }),
  pin: (projectId: string, topicId: string, pinned: boolean) =>
    request(`${groupPath(projectId, topicId)}/pin`, { method: 'PUT', body: { pinned } }),
}
