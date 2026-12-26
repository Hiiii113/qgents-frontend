import { z } from 'zod'

export const userSchema = z.object({
  id: z.string(),
  email: z.string(),
  displayName: z.string(),
  avatarUrl: z.string().nullable().optional().default(null),
})

export const authTokensSchema = z.object({
  accessToken: z.string().min(1),
  accessTokenExpiresIn: z.number().optional(),
  refreshToken: z.string().min(1),
  refreshTokenExpiresIn: z.number().optional(),
  user: userSchema,
})

export const avatarCredentialSchema = z.object({
  objectKey: z.string(),
  uploadUrl: z.string(),
  headers: z.record(z.string(), z.string()).optional().default({}),
})

export const avatarConfirmSchema = z.object({
  avatarUrl: z.string(),
})

export const messageAckSchema = z.object({
  message: z.string().optional().default(''),
})

export type User = z.infer<typeof userSchema>
export type AuthTokens = z.infer<typeof authTokensSchema>
export type AvatarCredential = z.infer<typeof avatarCredentialSchema>
