import { z } from 'zod'

export const projectRoleSchema = z.enum(['PROJECT_ADMIN', 'MEMBER'])

export const projectSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  role: projectRoleSchema,
  default_agent_id: z.string(),
  default_topic_id: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
})

export const projectsResponseSchema = z.object({
  projects: z.array(projectSchema),
})

export const projectMemberSchema = z.object({
  user_id: z.string(),
  email: z.string(),
  display_name: z.string(),
  role: projectRoleSchema,
  joined_at: z.string(),
})

export const projectMembersResponseSchema = z.object({
  members: z.array(projectMemberSchema),
})

export const projectAgentSchema = z.object({
  id: z.string(),
  project_id: z.string(),
  name: z.string(),
  system_prompt: z.string(),
  is_default: z.boolean(),
  created_at: z.string(),
})

export const projectAgentsResponseSchema = z.object({
  agents: z.array(projectAgentSchema),
})

export type ProjectRole = z.infer<typeof projectRoleSchema>
export type Project = z.infer<typeof projectSchema>
export type ProjectsResponse = z.infer<typeof projectsResponseSchema>
export type ProjectMember = z.infer<typeof projectMemberSchema>
export type Member = ProjectMember
export type ProjectMembersResponse = z.infer<typeof projectMembersResponseSchema>
export type ProjectAgent = z.infer<typeof projectAgentSchema>
export type Agent = ProjectAgent
export type ProjectAgentsResponse = z.infer<typeof projectAgentsResponseSchema>

export const memberSchema = projectMemberSchema
export const agentSchema = projectAgentSchema
