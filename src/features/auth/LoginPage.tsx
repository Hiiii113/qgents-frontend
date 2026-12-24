import { Link, useNavigate } from '@tanstack/react-router'
import { type FormEvent, useState } from 'react'
import { useLoginMutation } from '@/entities/auth'
import { Button, Field, Input } from '@/shared/ui'
import { AuthLayout } from './AuthLayout'
import { getRequestErrorMessage } from './errorMessage'

interface LoginFieldErrors {
  email?: string
  password?: string
}

export function LoginPage() {
  const navigate = useNavigate()
  const loginMutation = useLoginMutation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState<LoginFieldErrors>({})

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmedEmail = email.trim()
    const nextErrors: LoginFieldErrors = {}
    if (!trimmedEmail) nextErrors.email = '请输入邮箱'
    if (!password) nextErrors.password = '请输入密码'
    if (nextErrors.email || nextErrors.password) {
      setFieldErrors(nextErrors)
      return
    }
    setFieldErrors({})
    try {
      await loginMutation.mutateAsync({ email: trimmedEmail, password })
      await navigate({ to: '/projects' })
    } catch {
      // The error is rendered from mutation state below.
    }
  }

  return (
    <AuthLayout>
      <div>
        <h1 className="text-[30px] font-bold leading-tight tracking-[-0.035em] text-ink-900">
          登录 Qgents
        </h1>
        <p className="mt-2 text-[14px] leading-relaxed text-ink-500">
          进入团队项目与 AI 协作工作台。
        </p>

        <form onSubmit={handleSubmit} className="mt-8 flex flex-col gap-4" noValidate>
          <Field label="邮箱" htmlFor="login-email" error={fieldErrors.email}>
            <Input
              id="login-email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="name@company.com"
              className="h-11 rounded-[10px] px-3.5"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value)
                if (fieldErrors.email) {
                  setFieldErrors((current) => ({ ...current, email: undefined }))
                }
              }}
              aria-invalid={fieldErrors.email ? true : undefined}
              required
            />
          </Field>

          <Field label="密码" htmlFor="login-password" error={fieldErrors.password}>
            <Input
              id="login-password"
              name="password"
              type="password"
              autoComplete="current-password"
              placeholder="输入密码"
              className="h-11 rounded-[10px] px-3.5"
              value={password}
              onChange={(event) => {
                setPassword(event.target.value)
                if (fieldErrors.password) {
                  setFieldErrors((current) => ({ ...current, password: undefined }))
                }
              }}
              aria-invalid={fieldErrors.password ? true : undefined}
              required
            />
          </Field>

          {loginMutation.error ? (
            <div
              role="alert"
              className="rounded-[8px] border border-danger/25 bg-danger-soft px-3 py-2 text-[13px] leading-snug text-danger"
            >
              {getRequestErrorMessage(loginMutation.error)}
            </div>
          ) : null}

          <Button
            type="submit"
            className="mt-1 h-11 w-full rounded-full"
            loading={loginMutation.isPending}
          >
            登录
          </Button>
        </form>

        <p className="mt-6 text-center text-[13px] text-ink-500">
          还没有账号？{' '}
          <Link
            to="/register"
            className="font-medium text-mark transition-colors hover:text-mark-strong"
          >
            注册
          </Link>
        </p>
      </div>
    </AuthLayout>
  )
}
