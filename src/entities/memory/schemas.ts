import { z } from 'zod'

export const memoryDocumentSchema = z.object({
  content: z.string(),
  updated_at: z.string().nullable().optional(),
})

export const memoryTopicSchema = z.object({
  id: z.string(),
  project_id: z.string().optional().default(''),
  name: z.string(),
  is_default: z.boolean().optional().default(false),
  is_restricted: z.boolean().optional().default(false),
  pinned: z.boolean().optional().default(false),
  created_at: z.string().optional().default(''),
})

export const memoryTopicsResponseSchema = z.object({
  topics: z.array(memoryTopicSchema),
})

export type MemoryDocument = z.infer<typeof memoryDocumentSchema>
export type MemoryTopic = z.infer<typeof memoryTopicSchema>
export type MemoryTopicsResponse = z.infer<typeof memoryTopicsResponseSchema>

export const topicSummarySchema = memoryTopicSchema
export type TopicSummary = MemoryTopic
