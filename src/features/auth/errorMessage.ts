import { ApiError } from '@/shared/api/http'

export function getRequestErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return error.message || '请求失败，请稍后重试'
  }
  if (error instanceof Error && error.message) {
    return error.message
  }
  return '请求失败，请稍后重试'
}
