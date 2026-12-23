import { z } from 'zod'

export const projectSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().optional().default(''),
  role: z.string().optional().default('MEMBER'),
  default_agent_id: z.string().optional().default(''),
  default_topic_id: z.string().optional().default(''),
  created_at: z.string().optional().default(''),
  updated_at: z.string().optional().default(''),
})

export const projectsResponseSchema = z.object({
  projects: z.array(projectSchema),
})

export type Project = z.infer<typeof projectSchema>
export type ProjectsResponse = z.infer<typeof projectsResponseSchema>
