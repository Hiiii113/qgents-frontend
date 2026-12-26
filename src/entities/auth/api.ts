import { z } from 'zod'
import { projectSchema } from '@/entities/project/schemas'
import { apiRequest, apiRequestVoid } from '@/shared/api/http'
import {
  authTokensSchema,
  avatarConfirmSchema,
  avatarCredentialSchema,
  messageAckSchema,
  userSchema,
} from './schemas'

export const meResponseSchema = z.object({
  user: userSchema,
  projects: z.array(projectSchema).optional().default([]),
})

export type MeResponse = z.infer<typeof meResponseSchema>

export interface LoginInput {
  email: string
  password: string
}

export interface RegisterInput {
  email: string
  verificationCode: string
  password: string
  displayName: string
}

export interface ResetPasswordInput {
  email: string
  token: string
  newPassword: string
}

export const authApi = {
  login(input: LoginInput) {
    return apiRequest('/auth/login', authTokensSchema, {
      method: 'POST',
      body: input,
      skipAuth: true,
    })
  },

  sendRegisterCode(email: string) {
    return apiRequest('/auth/register/verification-codes', messageAckSchema, {
      method: 'POST',
      body: { email },
      skipAuth: true,
    })
  },

  register(input: RegisterInput) {
    return apiRequest('/auth/register', authTokensSchema, {
      method: 'POST',
      body: input,
      skipAuth: true,
    })
  },

  logout(refreshToken: string) {
    return apiRequestVoid('/auth/logout', {
      method: 'POST',
      body: { refreshToken },
      skipAuth: true,
    })
  },

  requestPasswordReset(email: string) {
    return apiRequest('/auth/password-reset-requests', messageAckSchema, {
      method: 'POST',
      body: { email },
      skipAuth: true,
    })
  },

  resetPassword(input: ResetPasswordInput) {
    return apiRequestVoid('/auth/password-resets', {
      method: 'POST',
      body: input,
      skipAuth: true,
    })
  },

  me(signal?: AbortSignal) {
    return apiRequest('/me', meResponseSchema, { signal })
  },

  updateMe(input: { displayName?: string; avatarUrl?: string | null }) {
    return apiRequest('/me', userSchema, {
      method: 'PATCH',
      body: input,
    })
  },

  createAvatarCredential(input: { mediaType: string; sizeBytes: number }) {
    return apiRequest('/me/avatar/credential', avatarCredentialSchema, {
      method: 'POST',
      body: input,
    })
  },

  confirmAvatar(objectKey: string) {
    return apiRequest('/me/avatar/confirm', avatarConfirmSchema, {
      method: 'POST',
      body: { objectKey },
    })
  },
}
