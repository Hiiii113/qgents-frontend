import { z } from 'zod'
import {
  apiRequest,
  apiRequestAllPages,
  apiRequestPage,
  apiRequestVoid,
  buildApiUrl,
  getSessionTokens,
  withQuery,
} from '@/shared/api/http'
import {
  attachmentConfirmSchema,
  attachmentCredentialSchema,
  chatMemberSchema,
  chatMessageSchema,
  directConversationSchema,
  type SendMessagePayload,
  topicSchema,
} from './schemas'

export function generateClientMessageId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `cmid-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

const topicPinSchema = z.object({
  topicId: z.string().optional(),
  pinned: z.boolean(),
})

export const chatApi = {
  listTopics(projectId: string, signal?: AbortSignal) {
    return apiRequestAllPages(`/projects/${encodeURIComponent(projectId)}/topics`, topicSchema, {
      signal,
    })
  },

  createTopic(
    projectId: string,
    input: { title: string; userIds?: string[]; agentIds?: string[] },
  ) {
    return apiRequest(`/projects/${encodeURIComponent(projectId)}/topics`, topicSchema, {
      method: 'POST',
      body: input,
    })
  },

  renameTopic(projectId: string, topicId: string, title: string) {
    return apiRequest(
      `/projects/${encodeURIComponent(projectId)}/topics/${encodeURIComponent(topicId)}`,
      topicSchema,
      { method: 'PATCH', body: { title } },
    )
  },

  pinTopic(projectId: string, topicId: string, pinned: boolean) {
    return apiRequest(
      `/projects/${encodeURIComponent(projectId)}/topics/${encodeURIComponent(topicId)}/pin`,
      topicPinSchema,
      { method: 'PUT', body: { pinned } },
    )
  },

  listTopicMembers(projectId: string, topicId: string, signal?: AbortSignal) {
    return apiRequest(
      `/projects/${encodeURIComponent(projectId)}/topics/${encodeURIComponent(topicId)}/members`,
      z.array(chatMemberSchema),
      { signal },
    )
  },

  addTopicMembers(
    projectId: string,
    topicId: string,
    input: { userIds?: string[]; agentIds?: string[] },
  ) {
    return apiRequestVoid(
      `/projects/${encodeURIComponent(projectId)}/topics/${encodeURIComponent(topicId)}/members`,
      { method: 'POST', body: input },
    )
  },

  markTopicRead(projectId: string, topicId: string, lastReadMessageId?: string) {
    return apiRequestVoid(
      `/projects/${encodeURIComponent(projectId)}/topics/${encodeURIComponent(topicId)}/read`,
      { method: 'POST', body: lastReadMessageId ? { lastReadMessageId } : {} },
    )
  },

  listTopicMessages(
    projectId: string,
    topicId: string,
    params: { cursor?: string; limit?: number } = {},
    signal?: AbortSignal,
  ) {
    return apiRequestPage(
      withQuery(
        `/projects/${encodeURIComponent(projectId)}/topics/${encodeURIComponent(topicId)}/messages`,
        { cursor: params.cursor, limit: params.limit ?? 50 },
      ),
      chatMessageSchema,
      { signal },
    )
  },

  incrementalTopicMessages(
    projectId: string,
    topicId: string,
    afterSequence: number,
    signal?: AbortSignal,
  ) {
    return apiRequest(
      withQuery(
        `/projects/${encodeURIComponent(projectId)}/topics/${encodeURIComponent(topicId)}/messages/incremental`,
        { afterSequence },
      ),
      z.array(chatMessageSchema),
      { signal },
    )
  },

  sendTopicMessage(projectId: string, topicId: string, payload: SendMessagePayload) {
    return apiRequest(
      `/projects/${encodeURIComponent(projectId)}/topics/${encodeURIComponent(topicId)}/messages`,
      chatMessageSchema,
      { method: 'POST', body: payload },
    )
  },

  listDirectConversations(projectId: string, signal?: AbortSignal) {
    return apiRequestAllPages(
      `/projects/${encodeURIComponent(projectId)}/direct-messages`,
      directConversationSchema,
      { signal },
    )
  },

  openDirectConversation(projectId: string, peerType: 'USER' | 'AGENT', peerId: string) {
    return apiRequest(
      `/projects/${encodeURIComponent(projectId)}/direct-messages`,
      directConversationSchema,
      { method: 'POST', body: { peerType, peerId } },
    )
  },

  listDirectMessages(
    projectId: string,
    conversationId: string,
    params: { cursor?: string; limit?: number } = {},
    signal?: AbortSignal,
  ) {
    return apiRequestPage(
      withQuery(
        `/projects/${encodeURIComponent(projectId)}/direct-messages/${encodeURIComponent(conversationId)}/messages`,
        { cursor: params.cursor, limit: params.limit ?? 50 },
      ),
      chatMessageSchema,
      { signal },
    )
  },

  incrementalDirectMessages(
    projectId: string,
    conversationId: string,
    afterSequence: number,
    signal?: AbortSignal,
  ) {
    return apiRequest(
      withQuery(
        `/projects/${encodeURIComponent(projectId)}/direct-messages/${encodeURIComponent(conversationId)}/messages/incremental`,
        { afterSequence },
      ),
      z.array(chatMessageSchema),
      { signal },
    )
  },

  sendDirectMessage(projectId: string, conversationId: string, payload: SendMessagePayload) {
    return apiRequest(
      `/projects/${encodeURIComponent(projectId)}/direct-messages/${encodeURIComponent(conversationId)}/messages`,
      chatMessageSchema,
      { method: 'POST', body: payload },
    )
  },

  markDirectRead(projectId: string, conversationId: string, lastReadMessageId?: string) {
    return apiRequestVoid(
      `/projects/${encodeURIComponent(projectId)}/direct-messages/${encodeURIComponent(conversationId)}/read`,
      { method: 'POST', body: lastReadMessageId ? { lastReadMessageId } : {} },
    )
  },

  async uploadAttachment(projectId: string, file: File) {
    const mediaType = file.type || 'application/octet-stream'
    const cred = await apiRequest(
      `/projects/${encodeURIComponent(projectId)}/attachments`,
      attachmentCredentialSchema,
      {
        method: 'POST',
        body: { name: file.name, mediaType, sizeBytes: file.size },
      },
    )

    if (cred.uploadUrl) {
      const putRes = await fetch(cred.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': mediaType, ...cred.headers },
        body: file,
      })
      if (!putRes.ok) throw new Error(`附件上传失败 (${putRes.status})`)
    } else {
      const token = getSessionTokens()?.accessToken
      const putRes = await fetch(
        buildApiUrl(
          `/projects/${encodeURIComponent(projectId)}/attachments/${encodeURIComponent(cred.attachmentId)}`,
        ),
        {
          method: 'PUT',
          headers: {
            'Content-Type': mediaType,
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: file,
        },
      )
      if (!putRes.ok) throw new Error(`附件上传失败 (${putRes.status})`)
    }

    const confirmed = await apiRequest(
      `/projects/${encodeURIComponent(projectId)}/attachments/${encodeURIComponent(cred.attachmentId)}/confirm`,
      attachmentConfirmSchema,
      { method: 'POST', body: {} },
    )

    return {
      attachmentId: cred.attachmentId,
      url:
        confirmed.url ||
        cred.url ||
        buildApiUrl(
          `/projects/${encodeURIComponent(projectId)}/attachments/${encodeURIComponent(cred.attachmentId)}/content`,
        ),
      name: file.name,
      size: file.size,
      mediaType,
    }
  },
}
