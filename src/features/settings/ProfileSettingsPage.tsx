import { LogOut } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { type User, useMeQuery, useUpdateMeMutation } from '@/entities/auth'
import { getRequestErrorMessage } from '@/features/auth/errorMessage'
import { useSignOut } from '@/features/auth/useSignOut'
import { Button, EmptyState, Field, Input, Skeleton } from '@/shared/ui'

function formatDate(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' })
}

function ProfileForm({ user }: { user: User }) {
  const updateMutation = useUpdateMeMutation()
  const [displayName, setDisplayName] = useState(user.display_name)
  const [saved, setSaved] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmed = displayName.trim()
    if (!trimmed) return
    setSaved(false)
    try {
      await updateMutation.mutateAsync(trimmed)
      setSaved(true)
    } catch {
      // The error is rendered from mutation state below.
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex max-w-[420px] flex-col gap-4">
      <Field label="昵称" htmlFor="settings-display-name">
        <Input
          id="settings-display-name"
          name="display_name"
          type="text"
          autoComplete="nickname"
          value={displayName}
          onChange={(event) => {
            setDisplayName(event.target.value)
            setSaved(false)
          }}
          required
        />
      </Field>

      {updateMutation.error ? (
        <div
          role="alert"
          className="rounded-[8px] border border-danger/25 bg-danger-soft px-3 py-2 text-[13px] leading-snug text-danger"
        >
          {getRequestErrorMessage(updateMutation.error)}
        </div>
      ) : null}

      <div className="flex items-center gap-3">
        <Button type="submit" loading={updateMutation.isPending} disabled={!displayName.trim()}>
          保存
        </Button>
        {saved ? <span className="text-[12px] text-ok">资料已保存</span> : null}
      </div>
    </form>
  )
}

export function ProfileSettingsPage() {
  const { data: user, isLoading, isError, error, refetch } = useMeQuery()
  const { signOut, isPending: signingOut } = useSignOut()

  if (isLoading) {
    return (
      <div className="mx-auto w-full max-w-[1160px] px-5 py-8 sm:px-8">
        <Skeleton className="h-7 w-32" />
        <Skeleton className="mt-2 h-4 w-64" />
        <Skeleton className="mt-6 h-[168px] w-full rounded-[14px]" />
        <Skeleton className="mt-5 h-[140px] w-full rounded-[14px]" />
      </div>
    )
  }

  if (isError || !user) {
    return (
      <div className="mx-auto w-full max-w-[1160px] px-5 py-8 sm:px-8">
        <header className="mb-6 border-b border-line pb-5">
          <h1 className="text-[22px] font-semibold leading-tight tracking-[-0.02em] text-ink-900">
            个人设置
          </h1>
        </header>
        <EmptyState
          title="无法加载个人资料"
          description={error ? getRequestErrorMessage(error) : '请稍后重试。'}
          action={
            <Button variant="quiet" size="sm" onClick={() => void refetch()}>
              重试
            </Button>
          }
        />
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-[1160px] px-5 py-8 sm:px-8">
      <header className="mb-6 border-b border-line pb-5">
        <h1 className="text-[22px] font-semibold leading-tight tracking-[-0.02em] text-ink-900">
          个人设置
        </h1>
        <p className="mt-1.5 text-[13px] leading-relaxed text-ink-500">
          管理个人资料与当前登录会话。
        </p>
      </header>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-5">
          <section className="rounded-[14px] border border-line bg-surface shadow-xs">
            <div className="border-b border-line px-5 py-4">
              <h2 className="text-[14px] font-semibold text-ink-900">个人资料</h2>
              <p className="mt-0.5 text-[12px] text-ink-400">
                显示在项目成员列表与协作消息中的名称。
              </p>
            </div>
            <div className="px-5 py-5">
              <ProfileForm user={user} />
            </div>
          </section>

          <section className="rounded-[14px] border border-line bg-surface shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
              <div>
                <h2 className="text-[14px] font-semibold text-ink-900">登录会话</h2>
                <p className="mt-0.5 text-[12px] text-ink-400">
                  退出后需要重新登录才能访问团队项目。
                </p>
              </div>
              <Button
                variant="quiet"
                onClick={() => void signOut()}
                loading={signingOut}
                className="text-danger hover:text-danger"
              >
                {signingOut ? null : <LogOut className="h-4 w-4" aria-hidden="true" />}
                退出登录
              </Button>
            </div>
          </section>
        </div>

        <section className="rounded-[14px] border border-line bg-surface shadow-xs">
          <div className="border-b border-line px-5 py-4">
            <h2 className="text-[14px] font-semibold text-ink-900">账户信息</h2>
          </div>
          <dl className="divide-y divide-line px-5">
            <div className="flex items-center justify-between gap-4 py-3">
              <dt className="text-[13px] text-ink-500">邮箱</dt>
              <dd className="truncate text-[13px] text-ink-900">{user.email}</dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-3">
              <dt className="text-[13px] text-ink-500">用户 ID</dt>
              <dd className="truncate font-mono text-[12px] tabular-nums text-ink-700">
                {user.id}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-3">
              <dt className="text-[13px] text-ink-500">创建时间</dt>
              <dd className="text-[13px] tabular-nums text-ink-900">
                {formatDate(user.created_at)}
              </dd>
            </div>
          </dl>
        </section>
      </div>
    </div>
  )
}
