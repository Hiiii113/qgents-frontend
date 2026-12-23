import { z } from 'zod'

export const userSchema = z.object({
  id: z.string(),
  email: z.string(),
  display_name: z.string(),
  created_at: z.string(),
})

export const sessionResponseSchema = z.object({
  user: userSchema,
  access_token: z.string(),
  refresh_token: z.string(),
  expires_in: z.number(),
})

export type User = z.infer<typeof userSchema>
export type SessionResponse = z.infer<typeof sessionResponseSchema>
