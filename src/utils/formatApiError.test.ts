import { describe, expect, it } from 'vitest'
import { ApiError } from '@/api'
import { formatApiError } from './formatApiError'

describe('formatApiError', () => {
  it('does not expose server details or requestId', () => {
    const error = new ApiError('Internal error', 500, {
      error: { code: 'INTERNAL_ERROR', message: 'Unexpected failure' },
      requestId: 'req-123',
    })

    expect(formatApiError(error)).toBe('服务暂时不可用，请稍后重试。')
    expect(formatApiError(error)).not.toContain('req-123')
  })

  it('does not expose requestId for a client error', () => {
    const error = new ApiError('Invalid field', 422, {
      error: { code: 'VALIDATION_FAILED', message: 'Invalid name' },
      requestId: 'req-123',
    })

    expect(formatApiError(error)).not.toContain('req-123')
  })

  it('uses a generic safe message instead of exposing backend details', () => {
    const error = new ApiError('password=secret', 500, {
      error: { code: 'INTERNAL_ERROR', message: 'C:\\private\\config.json failed' },
      requestId: 'req-private',
    })

    expect(formatApiError(error)).toBe('服务暂时不可用，请稍后重试。')
    expect(formatApiError(error)).not.toContain('INTERNAL_ERROR')
    expect(formatApiError(error)).not.toContain('config.json')
    expect(formatApiError(error)).not.toContain('req-private')
  })

  it('maps common request failures to concise guidance', () => {
    expect(formatApiError(new ApiError('secret', 401))).toBe(
      '账号或密码不正确，或登录状态已过期。',
    )
    expect(formatApiError(new ApiError('secret', 403))).toBe('当前账号没有权限执行此操作。')
    expect(formatApiError(new ApiError('secret', 422))).toBe('提交内容暂时无法处理，请检查后重试。')
    expect(formatApiError(new Error('C:\\private\\stack trace'))).toBe(
      '操作未能完成，请稍后重试。',
    )
  })
})
