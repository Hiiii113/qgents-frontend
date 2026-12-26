import { z } from 'zod'

export const topicLatestMessageSchema = z.object({
  senderName: z.string().nullable().optional(),
  text: z.string().nullable().optional(),
  type: z.string().nullable().optional(),
})

export const topicSchema = z.object({
  id: z.string(),
  projectId: z.string(),
  title: z.string(),
  createdBy: z.string().nullable().optional(),
  createdAt: z.string().nullable().optional(),
  lastMessageAt: z.string().nullable().optional(),
  latestActivityAt: z.string().nullable().optional(),
  latestMessage: topicLatestMessageSchema.nullable().optional(),
  memberCount: z.number().nullable().optional().default(0),
  unreadCount: z.number().nullable().optional().default(0),
  mentionedUnread: z.number().nullable().optional().default(0),
  pinned: z.boolean().nullable().optional().default(false),
  defaultTopic: z.boolean().nullable().optional().default(false),
})

export const directPeerSchema = z.object({
  id: z.string(),
  type: z.enum(['USER', 'AGENT']),
  displayName: z.string(),
  avatarUrl: z.string().nullable().optional().default(null),
})

export const directConversationSchema = z.object({
  id: z.string(),
  projectId: z.string(),
  peer: directPeerSchema,
  lastMessage: topicLatestMessageSchema.nullable().optional(),
  lastMessageAt: z.string().nullable().optional(),
  latestActivityAt: z.string().nullable().optional(),
  createdAt: z.string().nullable().optional(),
  unreadCount: z.number().nullable().optional().default(0),
})

export const chatMemberSchema = z.object({
  id: z.string(),
  displayName: z.string(),
  avatarUrl: z.string().nullable().optional().default(null),
  email: z.string().nullable().optional().default(null),
  memberType: z.enum(['USER', 'AGENT']),
  description: z.string().nullable().optional().default(null),
})

export const chatMentionSchema = z.object({
  type: z.enum(['USER', 'AGENT']),
  id: z.string(),
})

export const chatMessageSchema = z.object({
  id: z.string(),
  topicId: z.string(),
  sequence: z.number().nullable().optional(),
  type: z.enum(['TEXT', 'CODE', 'IMAGE', 'FILE', 'SYSTEM']).catch('TEXT'),
  content: z.record(z.string(), z.unknown()).nullable().optional().default({}),
  senderId: z.string().nullable().optional(),
  senderType: z.enum(['USER', 'AGENT', 'SYSTEM']).catch('USER'),
  senderName: z.string().nullable().optional(),
  replyToId: z.string().nullable().optional(),
  clientMessageId: z.string().nullable().optional(),
  mentions: z.array(chatMentionSchema).nullable().optional(),
  createdAt: z.string(),
})

export const attachmentCredentialSchema = z.object({
  attachmentId: z.string(),
  uploadUrl: z.string().nullable().optional(),
  method: z.string().optional().default('PUT'),
  expiresAt: z.string().nullable().optional(),
  headers: z.record(z.string(), z.string()).optional().default({}),
})

export const attachmentConfirmSchema = z.object({
  attachmentId: z.string(),
  status: z.string(),
})

export const attachmentInfoSchema = z.object({
  attachmentId: z.string(),
  fileName: z.string(),
  mediaType: z.string().nullable().optional().default(null),
  sizeBytes: z.number(),
  previewType: z.string(),
  previewable: z.boolean(),
  contentUrl: z.string(),
  expiresAt: z.string().nullable().optional(),
})

export const topicReadResponseSchema = z.object({
  topicId: z.string(),
  lastReadSequenceNo: z.number().nullable().optional(),
  unreadCount: z.number().optional().default(0),
})

export const directReadResponseSchema = z.object({
  conversationId: z.string(),
  lastReadSequenceNo: z.number().nullable().optional(),
  unreadCount: z.number().optional().default(0),
})

export type Topic = z.infer<typeof topicSchema>
export type DirectConversation = z.infer<typeof directConversationSchema>
export type ChatMember = z.infer<typeof chatMemberSchema>
export type ChatMention = z.infer<typeof chatMentionSchema>
export type ChatMessage = z.infer<typeof chatMessageSchema>
export type AttachmentInfo = z.infer<typeof attachmentInfoSchema>
export type TopicReadResponse = z.infer<typeof topicReadResponseSchema>
export type DirectReadResponse = z.infer<typeof directReadResponseSchema>

export interface SendMessagePayload {
  type: 'TEXT' | 'IMAGE' | 'FILE'
  content:
    | { text: string }
    | {
        attachmentId: string
        name: string
        size: number
        mediaType: string
      }
  mentions?: ChatMention[]
  replyToId?: string
  clientMessageId: string
}

export function getMessageField(message: ChatMessage, field: string): string {
  const value = message.content?.[field]
  return typeof value === 'string' ? value : ''
}

export function getMessageNumber(message: ChatMessage, field: string): number {
  const value = message.content?.[field]
  return typeof value === 'number' ? value : 0
}

export function getMessagePreviewText(message: ChatMessage): string {
  if (message.type === 'IMAGE') return '[图片]'
  if (message.type === 'FILE') return `[文件] ${getMessageField(message, 'name') || '附件'}`
  if (message.type === 'CODE') return getMessageField(message, 'code')
  return getMessageField(message, 'text')
}

export function stripMarkdownPreview(raw?: string | null, limit = 64): string {
  if (!raw) return ''
  return raw
    .replace(/```[\s\S]*?```/g, '[代码]')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '[图片]')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*_`#>~]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, limit)
}
