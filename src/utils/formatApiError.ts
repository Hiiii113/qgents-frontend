import { ApiError } from '@/api/client'

const STATUS_MESSAGES: Record<number, string> = {
  400: '提交内容暂时无法处理，请检查后重试。',
  401: '账号或密码不正确，或登录状态已过期。',
  403: '当前账号没有权限执行此操作。',
  404: '请求的内容暂时不可用，请刷新后重试。',
  409: '内容已发生变化，请刷新后重试。',
  413: '文件超出允许的大小，请选择较小的文件。',
  415: '暂不支持此类文件，请检查后重试。',
  422: '提交内容暂时无法处理，请检查后重试。',
  429: '操作过于频繁，请稍后重试。',
}

const GENERIC_ERROR = '操作未能完成，请稍后重试。'

/** 面向用户的错误只按 HTTP 状态归类，不展示服务端详情、异常文本或请求标识。 */
export function formatApiError(error: unknown): string {
  if (!(error instanceof ApiError)) return GENERIC_ERROR
  if (error.status >= 500) return '服务暂时不可用，请稍后重试。'
  return STATUS_MESSAGES[error.status] ?? GENERIC_ERROR
}
