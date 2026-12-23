import { apiRequest } from '@/shared/api/http'
import { sessionResponseSchema, userSchema } from './schemas'

async function login(email: string, password: string) {
  const payload = await apiRequest<unknown>('/api/v1/auth/login', {
    method: 'POST',
    body: { email, password },
    skipAuth: true,
  })
  return sessionResponseSchema.parse(payload)
}

async function register(email: string, password: string, displayName: string) {
  const payload = await apiRequest<unknown>('/api/v1/auth/register', {
    method: 'POST',
    body: { email, password, display_name: displayName },
    skipAuth: true,
  })
  return sessionResponseSchema.parse(payload)
}

async function me(signal?: AbortSignal) {
  const payload = await apiRequest<unknown>('/api/v1/me', { signal })
  return userSchema.parse(payload)
}

async function updateMe(displayName: string) {
  const payload = await apiRequest<unknown>('/api/v1/me', {
    method: 'PATCH',
    body: { display_name: displayName },
  })
  return userSchema.parse(payload)
}

async function logout(refreshToken: string): Promise<void> {
  await apiRequest<void>('/api/v1/auth/logout', {
    method: 'POST',
    body: { refresh_token: refreshToken },
    skipAuth: true,
  })
}

export const authApi = {
  login,
  register,
  me,
  updateMe,
  logout,
}
