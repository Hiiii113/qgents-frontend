import { Link, useNavigate } from '@tanstack/react-router'
import { type FormEvent, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { authApi } from '@/entities/auth'
import { getErrorMessage } from '@/shared/api/http'
import { Button, Field, Input } from '@/shared/ui'
import { AuthLayout } from './AuthLayout'

export function ForgotPasswordPage() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [token, setToken] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [countdown, setCountdown] = useState(0)
  const [sending, setSending] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (countdown <= 0) return
    const timer = setTimeout(() => setCountdown((v) => v - 1), 1000)
    return () => clearTimeout(timer)
  }, [countdown])

  async function handleSendCode() {
    if (!email.trim()) {
      setError('请先填写注册邮箱')
      return
    }
    setError(null)
    setSending(true)
    try {
      const res = await authApi.requestPasswordReset(email.trim())
      toast.success(res.message || '如果邮箱已注册，重置验证码已发送')
      setCountdown(60)
    } catch (err) {
      setError(getErrorMessage(err, '发送重置邮件失败'))
    } finally {
      setSending(false)
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!email.trim() || !token.trim() || !newPassword) {
      setError('请完整填写邮箱、验证码与新密码')
      return
    }
    setError(null)
    setSubmitting(true)
    try {
      await authApi.resetPassword({
        email: email.trim(),
        token: token.trim(),
        newPassword,
      })
      toast.success('密码已重置，请使用新密码登录')
      await navigate({ to: '/login' })
    } catch (err) {
      setError(getErrorMessage(err, '重置密码失败'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout
      title="重置密码"
      subtitle="通过注册邮箱验证码设置新的登录密码"
      footer={
        <Link to="/login" className="font-medium text-mark hover:text-mark-strong">
          返回登录
        </Link>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <Field label="注册邮箱" htmlFor="reset-email">
          <div className="flex gap-2">
            <Input
              id="reset-email"
              type="email"
              placeholder="name@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <Button
              variant="secondary"
              onClick={handleSendCode}
              disabled={sending || countdown > 0}
              className="w-[112px] justify-center tabular-nums"
            >
              {countdown > 0 ? `${countdown}s` : sending ? '发送中…' : '发送验证码'}
            </Button>
          </div>
        </Field>

        <Field label="重置验证码" htmlFor="reset-code">
          <Input
            id="reset-code"
            inputMode="numeric"
            maxLength={6}
            placeholder="输入 6 位验证码"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            className="font-mono tracking-[0.2em]"
            required
          />
        </Field>

        <Field label="新密码" htmlFor="reset-password">
          <Input
            id="reset-password"
            type="password"
            autoComplete="new-password"
            placeholder="设置新密码"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
          />
        </Field>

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
          {submitting ? '正在提交…' : '确认重置密码'}
        </Button>
      </form>
    </AuthLayout>
  )
}
