import { z } from 'zod'

export const agentStatusSchema = z.enum(['PENDING', 'ACTIVE', 'DISABLED'])

export const agentSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable().optional().default(''),
  avatarUrl: z.string().nullable().optional().default(null),
  defaultAgent: z.boolean().optional().default(false),
  status: agentStatusSchema.optional().default('ACTIVE'),
})

export type AgentStatus = z.infer<typeof agentStatusSchema>
export type Agent = z.infer<typeof agentSchema>
