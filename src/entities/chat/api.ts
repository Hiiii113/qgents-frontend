import { z } from 'zod'
import {
  apiRequest,
  apiRequestAllPages,
  apiRequestPage,
  apiRequestVoid,
  buildApiUrl,
  getSessionTokens,
  refreshSessionAccessToken,
  withQuery,
} from '@/shared/api/http'
import {
  attachmentConfirmSchema,
  attachmentCredentialSchema,
  attachmentInfoSchema,
  chatMemberSchema,
  chatMessageSchema,
  directConversationSchema,
  directReadResponseSchema,
  type SendMessagePayload,
  topicReadResponseSchema,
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

  markTopicRead(projectId: string, topicId: string) {
    return apiRequest(
      `/projects/${encodeURIComponent(projectId)}/topics/${encodeURIComponent(topicId)}/read`,
      topicReadResponseSchema,
      { method: 'POST', body: {} },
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
    limit = 100,
  ) {
    return apiRequestPage(
      withQuery(
        `/projects/${encodeURIComponent(projectId)}/topics/${encodeURIComponent(topicId)}/messages/incremental`,
        { afterSequence, limit },
      ),
      chatMessageSchema,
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
    limit = 100,
  ) {
    return apiRequestPage(
      withQuery(
        `/projects/${encodeURIComponent(projectId)}/direct-messages/${encodeURIComponent(conversationId)}/messages/incremental`,
        { afterSequence, limit },
      ),
      chatMessageSchema,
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

  markDirectRead(projectId: string, conversationId: string) {
    return apiRequest(
      `/projects/${encodeURIComponent(projectId)}/direct-messages/${encodeURIComponent(conversationId)}/read`,
      directReadResponseSchema,
      { method: 'POST', body: {} },
    )
  },

  getAttachmentInfo(projectId: string, attachmentId: string, signal?: AbortSignal) {
    return apiRequest(
      `/projects/${encodeURIComponent(projectId)}/attachments/${encodeURIComponent(attachmentId)}`,
      attachmentInfoSchema,
      { signal },
    )
  },

  async uploadAttachment(projectId: string, file: File) {
    const contentType = file.type || 'application/octet-stream'
    const cred = await apiRequest(
      `/projects/${encodeURIComponent(projectId)}/attachments`,
      attachmentCredentialSchema,
      {
        method: 'POST',
        body: { fileName: file.name, contentType, sizeBytes: file.size },
      },
    )

    const fallbackLocalPath = `/projects/${encodeURIComponent(projectId)}/attachments/${encodeURIComponent(cred.attachmentId)}`
    const rawTarget = cred.uploadUrl?.trim() || fallbackLocalPath
    const isExternalUrl = /^https?:\/\//i.test(rawTarget)
    const uploadUrl = isExternalUrl ? rawTarget : buildApiUrl(rawTarget)
    const method = (cred.method || 'PUT').toUpperCase()

    const sendUpload = (accessToken?: string) => {
      const headers = new Headers(cred.headers)
      if (!headers.has('Content-Type')) {
        headers.set('Content-Type', contentType)
      }
      if (!isExternalUrl && accessToken && !headers.has('Authorization')) {
        headers.set('Authorization', `Bearer ${accessToken}`)
      }
      return fetch(uploadUrl, {
        method,
        headers,
        body: file,
      })
    }

    let uploadRes = await sendUpload(isExternalUrl ? undefined : getSessionTokens()?.accessToken)
    if (!isExternalUrl && uploadRes.status === 401) {
      const refreshedToken = await refreshSessionAccessToken()
      if (refreshedToken) {
        uploadRes = await sendUpload(refreshedToken)
      }
    }
    if (!uploadRes.ok) {
      throw new Error(`附件上传失败 (${uploadRes.status})`)
    }

    const confirmed = await apiRequest(
      `/projects/${encodeURIComponent(projectId)}/attachments/${encodeURIComponent(cred.attachmentId)}/confirm`,
      attachmentConfirmSchema,
      { method: 'POST', body: {} },
    )

    return {
      attachmentId: confirmed.attachmentId || cred.attachmentId,
      name: file.name,
      size: file.size,
      mediaType: contentType,
    }
  },
}
