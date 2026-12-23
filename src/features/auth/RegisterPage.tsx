import { Link, useNavigate } from '@tanstack/react-router'
import { type FormEvent, useState } from 'react'
import { useRegisterMutation } from '@/entities/auth'
import { Button, Field, Input } from '@/shared/ui'
import { AuthLayout } from './AuthLayout'
import { getRequestErrorMessage } from './errorMessage'

export function RegisterPage() {
  const navigate = useNavigate()
  const registerMutation = useRegisterMutation()
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmedName = displayName.trim()
    const trimmedEmail = email.trim()
    if (!trimmedName || !trimmedEmail || !password) return
    try {
      await registerMutation.mutateAsync({
        email: trimmedEmail,
        password,
        displayName: trimmedName,
      })
      await navigate({ to: '/projects' })
    } catch {
      // The error is rendered from mutation state below.
    }
  }

  return (
    <AuthLayout>
      <div className="rounded-[14px] border border-line bg-surface p-6 shadow-card sm:p-7">
        <h1 className="text-[24px] font-semibold leading-tight tracking-[-0.02em] text-ink-900">
          注册 Qgents
        </h1>
        <p className="mt-1.5 text-[13px] leading-relaxed text-ink-400">
          创建账号，开始与团队和 Qgent 协作。
        </p>

        <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4" noValidate>
          <Field label="昵称" htmlFor="register-display-name">
            <Input
              id="register-display-name"
              name="display_name"
              type="text"
              autoComplete="nickname"
              placeholder="团队成员看到的名字"
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              required
            />
          </Field>

          <Field label="邮箱" htmlFor="register-email">
            <Input
              id="register-email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="name@company.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </Field>

          <Field label="密码" htmlFor="register-password">
            <Input
              id="register-password"
              name="password"
              type="password"
              autoComplete="new-password"
              placeholder="至少 8 位字符"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </Field>

          {registerMutation.error ? (
            <div
              role="alert"
              className="rounded-[8px] border border-danger/25 bg-danger-soft px-3 py-2 text-[13px] leading-snug text-danger"
            >
              {getRequestErrorMessage(registerMutation.error)}
            </div>
          ) : null}

          <Button type="submit" className="mt-1 w-full" loading={registerMutation.isPending}>
            注册
          </Button>
        </form>

        <p className="mt-5 text-center text-[13px] text-ink-500">
          已有账号？{' '}
          <Link
            to="/login"
            className="font-medium text-mark transition-colors hover:text-mark-strong"
          >
            登录
          </Link>
        </p>
      </div>
    </AuthLayout>
  )
}
