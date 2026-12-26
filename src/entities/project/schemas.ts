import { z } from 'zod'

export const projectRoleSchema = z.enum(['PROJECT_ADMIN', 'PROJECT_MEMBER'])
export const projectStatusSchema = z.enum(['ACTIVE', 'ARCHIVED'])

export const projectSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable().optional().default(''),
  role: projectRoleSchema,
  status: projectStatusSchema.optional().default('ACTIVE'),
  memberCount: z.number().nullable().optional().default(0),
  avatarUrl: z.string().nullable().optional().default(null),
})

export const projectMemberSchema = z.object({
  userId: z.string(),
  displayName: z.string().optional().default(''),
  email: z.string().optional().default(''),
  avatarUrl: z.string().nullable().optional().default(null),
  role: projectRoleSchema,
})

export type ProjectRole = z.infer<typeof projectRoleSchema>
export type ProjectStatus = z.infer<typeof projectStatusSchema>
export type Project = z.infer<typeof projectSchema>
export type ProjectMember = z.infer<typeof projectMemberSchema>
