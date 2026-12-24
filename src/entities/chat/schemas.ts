import { z } from 'zod'

export const conversationTypeSchema = z.enum(['topic', 'dm'])
export const senderTypeSchema = z.enum(['user', 'agent'])

export const topicSchema = z.object({
  id: z.string(),
  project_id: z.string(),
  name: z.string(),
  is_default: z.boolean(),
  is_restricted: z.boolean(),
  pinned: z.boolean(),
  last_read_seq: z.number(),
  unread_count: z.number(),
  unread_mention_count: z.number(),
  latest_message_seq: z.number(),
  latest_message_preview: z.string().optional(),
  latest_activity_at: z.string(),
  created_at: z.string(),
})

export const topicsResponseSchema = z.object({
  topics: z.array(topicSchema),
})

export const directConversationSchema = z.object({
  id: z.string(),
  project_id: z.string(),
  peer_user_id: z.string().optional(),
  peer_agent_id: z.string().optional(),
  last_read_seq: z.number(),
  unread_count: z.number(),
  latest_message_seq: z.number(),
  latest_message_preview: z.string().optional(),
  latest_activity_at: z.string(),
  created_at: z.string(),
})

export const dmsResponseSchema = z.object({
  dms: z.array(directConversationSchema),
})

export const messageSchema = z.object({
  id: z.string(),
  seq: z.number(),
  project_id: z.string(),
  conversation_type: conversationTypeSchema,
  conversation_id: z.string(),
  sender_type: senderTypeSchema,
  sender_user_id: z.string().optional(),
  sender_agent_id: z.string().optional(),
  content: z.string(),
  reply_to_id: z.string().optional(),
  client_message_id: z.string().optional(),
  mentioned_agent_ids: z.array(z.string()).default([]),
  mentioned_user_ids: z.array(z.string()).default([]),
  pinned_at: z.string().nullish(),
  pinned_by: z.string().optional(),
  created_at: z.string(),
})

export const messagesResponseSchema = z.object({
  messages: z.array(messageSchema),
})

export const sendMessageResultSchema = z.object({
  message: messageSchema,
  triggered_agent_ids: z.array(z.string()),
  run_ids: z.array(z.string()).optional(),
})

export const topicMemberSchema = z.object({
  user_id: z.string(),
  email: z.string(),
  display_name: z.string(),
  role: z.string(),
})

export const topicAgentSchema = z.object({
  agent_id: z.string(),
  name: z.string(),
  is_default: z.boolean(),
})

export const topicMembersSchema = z.object({
  members: z.array(topicMemberSchema),
  agents: z.array(topicAgentSchema),
})

export const topicPinSchema = z.object({
  topic_id: z.string(),
  pinned: z.boolean(),
})

export const readCursorSchema = z.object({
  conversation_type: conversationTypeSchema,
  conversation_id: z.string(),
  last_read_seq: z.number(),
})

export type ConversationType = z.infer<typeof conversationTypeSchema>
export type SenderType = z.infer<typeof senderTypeSchema>
export type Topic = z.infer<typeof topicSchema>
export type TopicsResponse = z.infer<typeof topicsResponseSchema>
export type DirectConversation = z.infer<typeof directConversationSchema>
export type DMsResponse = z.infer<typeof dmsResponseSchema>
export type Message = z.infer<typeof messageSchema>
export type MessagesResponse = z.infer<typeof messagesResponseSchema>
export type SendMessageResult = z.infer<typeof sendMessageResultSchema>
export type TopicMember = z.infer<typeof topicMemberSchema>
export type TopicAgent = z.infer<typeof topicAgentSchema>
export type TopicMembers = z.infer<typeof topicMembersSchema>
export type TopicPin = z.infer<typeof topicPinSchema>
export type ReadCursor = z.infer<typeof readCursorSchema>
