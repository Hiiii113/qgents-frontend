import { Link, useNavigate } from '@tanstack/react-router'
import { type FormEvent, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { authApi } from '@/entities/auth'
import { getErrorMessage, setSessionTokens } from '@/shared/api/http'
import { Button, Field, Input } from '@/shared/ui'
import { AuthLayout } from './AuthLayout'

export function RegisterPage() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [verificationCode, setVerificationCode] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [password, setPassword] = useState('')
  const [countdown, setCountdown] = useState(0)
  const [sendingCode, setSendingCode] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (countdown <= 0) return
    const timer = setTimeout(() => setCountdown((v) => v - 1), 1000)
    return () => clearTimeout(timer)
  }, [countdown])

  async function handleSendCode() {
    const trimmedEmail = email.trim()
    if (!trimmedEmail) {
      setError('请先填写邮箱地址')
      return
    }
    setError(null)
    setSendingCode(true)
    try {
      const res = await authApi.sendRegisterCode(trimmedEmail)
      toast.success(res.message || '验证码已发送，请查收邮箱')
      setCountdown(60)
    } catch (err) {
      setError(getErrorMessage(err, '验证码发送失败'))
    } finally {
      setSendingCode(false)
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!email.trim() || !verificationCode.trim() || !displayName.trim() || !password) {
      setError('请完整填写所有注册信息')
      return
    }
    setError(null)
    setSubmitting(true)
    try {
      const tokens = await authApi.register({
        email: email.trim(),
        verificationCode: verificationCode.trim(),
        displayName: displayName.trim(),
        password,
      })
      setSessionTokens({
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
      })
      toast.success('注册成功，欢迎加入 Qgents')
      await navigate({ to: '/projects' })
    } catch (err) {
      setError(getErrorMessage(err, '注册失败，请检查输入信息'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout
      title="创建账号"
      subtitle="验证邮箱后即可创建或加入项目"
      footer={
        <span>
          已有账号？{' '}
          <Link to="/login" className="font-medium text-mark hover:text-mark-strong">
            返回登录
          </Link>
        </span>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <Field label="工作邮箱" htmlFor="reg-email">
          <div className="flex gap-2">
            <Input
              id="reg-email"
              type="email"
              autoComplete="email"
              placeholder="name@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <Button
              variant="secondary"
              onClick={handleSendCode}
              disabled={sendingCode || countdown > 0}
              className="w-[112px] justify-center tabular-nums"
            >
              {countdown > 0 ? `${countdown}s` : sendingCode ? '发送中…' : '获取验证码'}
            </Button>
          </div>
        </Field>

        <Field label="邮箱验证码" htmlFor="reg-code" hint="6 位数字，10 分钟内有效">
          <Input
            id="reg-code"
            inputMode="numeric"
            maxLength={6}
            placeholder="000000"
            value={verificationCode}
            onChange={(e) => setVerificationCode(e.target.value)}
            className="font-mono tracking-[0.2em]"
            required
          />
        </Field>

        <Field label="显示名称" htmlFor="reg-name">
          <Input
            id="reg-name"
            autoComplete="name"
            placeholder="你的名字或昵称"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            required
          />
        </Field>

        <Field label="密码" htmlFor="reg-password">
          <Input
            id="reg-password"
            type="password"
            autoComplete="new-password"
            placeholder="设置登录密码"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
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
          {submitting ? '正在创建…' : '创建账号'}
        </Button>
      </form>
    </AuthLayout>
  )
}
