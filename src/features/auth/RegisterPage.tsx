import { Link, useNavigate } from '@tanstack/react-router'
import { type FormEvent, useState } from 'react'
import { useRegisterMutation } from '@/entities/auth'
import { Button, Field, Input } from '@/shared/ui'
import { AuthLayout } from './AuthLayout'
import { getRequestErrorMessage } from './errorMessage'

interface RegisterFieldErrors {
  displayName?: string
  email?: string
  password?: string
}

function utf8ByteLength(value: string): number {
  return new TextEncoder().encode(value).length
}

export function RegisterPage() {
  const navigate = useNavigate()
  const registerMutation = useRegisterMutation()
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState<RegisterFieldErrors>({})

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmedName = displayName.trim()
    const trimmedEmail = email.trim()
    const nextErrors: RegisterFieldErrors = {}
    if (!trimmedName) nextErrors.displayName = '请输入昵称'
    if (!trimmedEmail) nextErrors.email = '请输入邮箱'
    if (!password) {
      nextErrors.password = '请输入密码'
    } else {
      const bytes = utf8ByteLength(password)
      if (bytes < 8 || bytes > 72) {
        nextErrors.password = '密码长度需为 8-72 个 UTF-8 字节'
      }
    }
    if (nextErrors.displayName || nextErrors.email || nextErrors.password) {
      setFieldErrors(nextErrors)
      return
    }
    setFieldErrors({})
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
      <div>
        <h1 className="text-[30px] font-bold leading-tight tracking-[-0.035em] text-ink-900">
          注册 Qgents
        </h1>
        <p className="mt-2 text-[14px] leading-relaxed text-ink-500">
          创建账号，开始与团队和 Qgent 协作。
        </p>

        <form onSubmit={handleSubmit} className="mt-8 flex flex-col gap-4" noValidate>
          <Field label="昵称" htmlFor="register-display-name" error={fieldErrors.displayName}>
            <Input
              id="register-display-name"
              name="display_name"
              type="text"
              autoComplete="nickname"
              placeholder="团队成员看到的名字"
              className="h-11 rounded-[10px] px-3.5"
              value={displayName}
              onChange={(event) => {
                setDisplayName(event.target.value)
                if (fieldErrors.displayName) {
                  setFieldErrors((current) => ({ ...current, displayName: undefined }))
                }
              }}
              aria-invalid={fieldErrors.displayName ? true : undefined}
              required
            />
          </Field>

          <Field label="邮箱" htmlFor="register-email" error={fieldErrors.email}>
            <Input
              id="register-email"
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

          <Field
            label="密码"
            htmlFor="register-password"
            error={fieldErrors.password}
            hint="密码长度为 8-72 个 UTF-8 字节"
          >
            <Input
              id="register-password"
              name="password"
              type="password"
              autoComplete="new-password"
              placeholder="8-72 个 UTF-8 字节"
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

          {registerMutation.error ? (
            <div
              role="alert"
              className="rounded-[8px] border border-danger/25 bg-danger-soft px-3 py-2 text-[13px] leading-snug text-danger"
            >
              {getRequestErrorMessage(registerMutation.error)}
            </div>
          ) : null}

          <Button
            type="submit"
            className="mt-1 h-11 w-full rounded-full"
            loading={registerMutation.isPending}
          >
            注册
          </Button>
        </form>

        <p className="mt-6 text-center text-[13px] text-ink-500">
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
