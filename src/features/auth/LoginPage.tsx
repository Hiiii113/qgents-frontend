import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { type FormEvent, useState } from 'react'
import { toast } from 'sonner'
import type { LoginSearch } from '@/app/router'
import { authApi } from '@/entities/auth'
import { getErrorMessage, setSessionTokens } from '@/shared/api/http'
import { consumeReturnTarget } from '@/shared/lib/authRedirect'
import { Button, Field, Input } from '@/shared/ui'
import { AuthLayout } from './AuthLayout'

export function LoginPage() {
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as LoginSearch
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const trimmedEmail = email.trim()
    if (!trimmedEmail || !password) {
      setError('请输入邮箱和密码')
      return
    }

    setError(null)
    setSubmitting(true)
    try {
      const tokens = await authApi.login({ email: trimmedEmail, password })
      setSessionTokens({
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
      })
      toast.success(`欢迎回来，${tokens.user.displayName}`)
      const target = consumeReturnTarget(search.redirect)
      await navigate({
        to: target.pathname as '/projects',
        search: target.search as never,
        hash: target.hash,
        replace: true,
      })
    } catch (err) {
      setError(getErrorMessage(err, '登录失败，请检查邮箱或密码'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout
      title="登录"
      footer={
        <span>
          还没有账号？{' '}
          <Link to="/register" className="font-medium text-mark hover:text-mark-strong">
            立即注册
          </Link>
        </span>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <Field label="工作邮箱" htmlFor="login-email">
          <Input
            id="login-email"
            type="email"
            autoComplete="email"
            placeholder="name@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </Field>

        <Field label="密码" htmlFor="login-password">
          <Input
            id="login-password"
            type="password"
            autoComplete="current-password"
            placeholder="输入登录密码"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </Field>

        <div className="flex justify-end">
          <Link to="/forgot-password" className="text-[13px] text-ink-500 hover:text-mark">
            忘记密码？
          </Link>
        </div>

        {error ? (
          <div
            role="alert"
            className="rounded-[8px] border border-danger/25 bg-danger-soft px-3 py-2 text-[13px] text-danger"
          >
            {error}
          </div>
        ) : null}

        <Button
          type="submit"
          variant="primary"
          className="w-full justify-center"
          disabled={submitting}
        >
          {submitting ? '正在登录…' : '登录'}
        </Button>
      </form>
    </AuthLayout>
  )
}
