import { z } from 'zod'

export const runConversationTypeSchema = z.enum(['topic', 'dm'])
export const runStatusSchema = z.enum(['running', 'completed', 'failed', 'canceled'])
export const toolKindSchema = z.enum(['read_only', 'write'])

export const toolCallViewSchema = z.object({
  seq: z.number(),
  call_id: z.string(),
  tool_name: z.string(),
  kind: toolKindSchema,
  arguments: z.string(),
  output: z.string(),
  is_error: z.boolean(),
  duration_ms: z.number(),
  created_at: z.string(),
})

export const runViewSchema = z.object({
  id: z.string(),
  project_id: z.string(),
  conversation_type: runConversationTypeSchema,
  conversation_id: z.string(),
  trigger_message_id: z.string(),
  agent_id: z.string(),
  reply_message_id: z.string().optional(),
  workspace_root: z.string().optional(),
  status: runStatusSchema,
  reasoning_content: z.string().optional(),
  final_content: z.string().optional(),
  error_message: z.string().optional(),
  prompt_tokens: z.number(),
  completion_tokens: z.number(),
  total_tokens: z.number(),
  compacted: z.boolean(),
  tool_calls: z.array(toolCallViewSchema),
  created_at: z.string(),
  finished_at: z.string().optional(),
})

export const runsResponseSchema = z.object({
  runs: z.array(runViewSchema),
})

export type RunConversationType = z.infer<typeof runConversationTypeSchema>
export type RunStatus = z.infer<typeof runStatusSchema>
export type ToolKind = z.infer<typeof toolKindSchema>
export type ToolCallView = z.infer<typeof toolCallViewSchema>
export type RunView = z.infer<typeof runViewSchema>
export type RunsResponse = z.infer<typeof runsResponseSchema>
