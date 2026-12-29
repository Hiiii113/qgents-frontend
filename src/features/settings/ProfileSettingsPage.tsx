import { useQueryClient } from '@tanstack/react-query'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { ExternalLink, Monitor, Moon, RefreshCw, Sun, Upload } from 'lucide-react'
import { type ChangeEvent, type FormEvent, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import {
  authApi,
  authKeys,
  type MeResponse,
  useMeQuery,
  useUpdateMeMutation,
} from '@/entities/auth'
import {
  githubKeys,
  useCreateInstallationMutation,
  useGitHubInstallationsQuery,
  useSyncInstallationMutation,
} from '@/entities/github'
import { uploadAvatarFlow } from '@/shared/api/avatarUpload'
import { getErrorMessage } from '@/shared/api/http'
import { cn } from '@/shared/lib/cn'
import { type ThemeMode, useTheme } from '@/shared/theme'
import {
  Avatar,
  Button,
  EmptyState,
  Field,
  Input,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Tag,
} from '@/shared/ui'

const THEME_MODES: { mode: ThemeMode; label: string; icon: typeof Sun }[] = [
  { mode: 'light', label: '浅色', icon: Sun },
  { mode: 'dark', label: '黑夜', icon: Moon },
  { mode: 'system', label: '跟随系统', icon: Monitor },
]

function ProfileForm({ user }: { user: MeResponse['user'] }) {
  const queryClient = useQueryClient()
  const updateMe = useUpdateMeMutation()
  const fileRef = useRef<HTMLInputElement>(null)
  const [displayName, setDisplayName] = useState(user.displayName)
  const [uploadingAvatar, setUploadingAvatar] = useState(false)

  async function handleSave(event: FormEvent) {
    event.preventDefault()
    if (!displayName.trim()) {
      toast.error('显示名称不能为空')
      return
    }
    try {
      const updated = await updateMe.mutateAsync({ displayName: displayName.trim() })
      setDisplayName(updated.displayName)
      toast.success('已保存')
    } catch (err) {
      toast.error(getErrorMessage(err, '保存失败'))
    }
  }

  async function handleAvatarChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setUploadingAvatar(true)
    try {
      const avatarUrl = await uploadAvatarFlow(
        file,
        (input) => authApi.createAvatarCredential(input),
        (objectKey) => authApi.confirmAvatar(objectKey),
      )
      queryClient.setQueryData<MeResponse>(authKeys.me, (prev) =>
        prev ? { ...prev, user: { ...prev.user, avatarUrl } } : prev,
      )
      void queryClient.invalidateQueries({ queryKey: authKeys.me })
      toast.success('头像已更新')
    } catch (err) {
      toast.error(getErrorMessage(err, '头像上传失败'))
    } finally {
      setUploadingAvatar(false)
    }
  }

  return (
    <section className="rounded-[10px] border border-line bg-surface p-5">
      <div className="flex items-center justify-between gap-4 border-b border-line pb-4">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar name={user.displayName} src={user.avatarUrl} size="lg" />
          <div className="min-w-0">
            <p className="truncate text-[15px] font-semibold text-ink-900">{user.displayName}</p>
            <p className="truncate text-[12px] text-ink-400">{user.email}</p>
          </div>
        </div>
        <div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleAvatarChange}
          />
          <Button
            variant="secondary"
            size="sm"
            leadingIcon={<Upload className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() => fileRef.current?.click()}
            disabled={uploadingAvatar}
          >
            {uploadingAvatar ? '上传中…' : '更换头像'}
          </Button>
        </div>
      </div>

      <form onSubmit={handleSave} className="mt-4 space-y-4">
        <Field label="显示名称" htmlFor="profile-name">
          <Input
            id="profile-name"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            maxLength={120}
            required
          />
        </Field>

        <Field label="账号邮箱" htmlFor="profile-email">
          <Input id="profile-email" value={user.email} disabled />
        </Field>

        <div className="flex justify-end">
          <Button type="submit" variant="primary" disabled={updateMe.isPending}>
            {updateMe.isPending ? '保存中…' : '保存资料'}
          </Button>
        </div>
      </form>
    </section>
  )
}

function GitHubAuthorizationCard() {
  const installationsQuery = useGitHubInstallationsQuery()
  const createInstallation = useCreateInstallationMutation()
  const syncInstallation = useSyncInstallationMutation()
  const installations = installationsQuery.data ?? []

  async function handleConnect() {
    try {
      const { installationUrl } = await createInstallation.mutateAsync()
      window.location.assign(installationUrl)
    } catch (err) {
      toast.error(getErrorMessage(err, '发起 GitHub 授权失败'))
    }
  }

  return (
    <section className="rounded-[10px] border border-line bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[14px] font-semibold text-ink-900">GitHub 授权</h2>
          <p className="mt-1 text-[13px] text-ink-500">
            连接 GitHub 后，可将已授权的仓库导入你管理的项目。
          </p>
        </div>
        {installationsQuery.isSuccess ? (
          <Button
            variant="secondary"
            size="sm"
            leadingIcon={<ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />}
            disabled={createInstallation.isPending}
            onClick={() => void handleConnect()}
          >
            {installations.length > 0 ? '管理授权' : '连接 GitHub'}
          </Button>
        ) : null}
      </div>

      {installationsQuery.isLoading ? (
        <Skeleton className="mt-3 h-10 w-full" />
      ) : installationsQuery.isError ? (
        <EmptyState
          title="GitHub 授权加载失败"
          description={getErrorMessage(installationsQuery.error)}
          action={
            <Button variant="secondary" size="sm" onClick={() => void installationsQuery.refetch()}>
              重试
            </Button>
          }
        />
      ) : installations.length > 0 ? (
        <ul className="mt-3 divide-y divide-line border-t border-line">
          {installations.map((installation) => (
            <li key={installation.id} className="flex items-center justify-between gap-3 pt-3 pb-2">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <span className="truncate text-[13px] font-medium text-ink-900">
                  {installation.accountLogin}
                </span>
                {installation.suspended ? (
                  <Tag tone="danger">已暂停</Tag>
                ) : (
                  <Tag tone="ok">已连接</Tag>
                )}
              </div>
              <Button
                variant="ghost"
                size="sm"
                leadingIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
                aria-label={`同步 ${installation.accountLogin}`}
                disabled={syncInstallation.isPending}
                onClick={() =>
                  syncInstallation.mutate(installation.id, {
                    onSuccess: () => toast.success('已同步仓库列表'),
                    onError: (err) => toast.error(getErrorMessage(err, '同步失败')),
                  })
                }
              >
                同步
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}

type SettingsTab = 'general' | 'appearance' | 'integrations'

export function ProfileSettingsPage() {
  const { githubInstalled } = useSearch({ from: '/_app/settings' })
  const navigate = useNavigate({ from: '/settings' })
  const queryClient = useQueryClient()
  const callbackHandled = useRef(false)
  const [tab, setTab] = useState<SettingsTab>(githubInstalled === '1' ? 'integrations' : 'general')
  const { data: me, isLoading, isError, error, refetch } = useMeQuery()
  const { mode: themeMode, setMode: setThemeMode } = useTheme()

  useEffect(() => {
    if (githubInstalled !== '1') {
      callbackHandled.current = false
      return
    }
    if (callbackHandled.current) return
    callbackHandled.current = true
    setTab('integrations')
    toast.success('GitHub 授权已更新')
    void queryClient.invalidateQueries({ queryKey: githubKeys.installations })
    void queryClient.invalidateQueries({ queryKey: githubKeys.available })
    void navigate({
      search: (prev) => ({ ...prev, githubInstalled: undefined }),
      hash: true,
      replace: true,
    })
  }, [githubInstalled, navigate, queryClient])

  return (
    <div className="mx-auto w-full max-w-[680px] px-6 py-8">
      <h1 className="text-[20px] font-semibold tracking-[-0.02em] text-ink-900">个人设置</h1>

      <Tabs value={tab} onValueChange={(value) => setTab(value as SettingsTab)} className="mt-5">
        <TabsList>
          <TabsTrigger value="general">常规</TabsTrigger>
          <TabsTrigger value="appearance">外观</TabsTrigger>
          <TabsTrigger value="integrations">集成</TabsTrigger>
        </TabsList>

        <TabsContent value="general" className="mt-5">
          {isLoading ? (
            <div className="space-y-4">
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-32 w-full" />
            </div>
          ) : isError || !me ? (
            <EmptyState
              title="个人资料加载失败"
              description={getErrorMessage(error)}
              action={
                <Button variant="secondary" onClick={() => void refetch()}>
                  重试
                </Button>
              }
            />
          ) : (
            <ProfileForm key={me.user.id} user={me.user} />
          )}
        </TabsContent>

        <TabsContent value="appearance" className="mt-5">
          <section className="rounded-[10px] border border-line bg-surface p-5">
            <h2 className="text-[14px] font-semibold text-ink-900">外观</h2>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {THEME_MODES.map((opt) => {
                const Icon = opt.icon
                const active = themeMode === opt.mode
                return (
                  <button
                    key={opt.mode}
                    type="button"
                    onClick={() => setThemeMode(opt.mode)}
                    className={cn(
                      'flex h-[38px] items-center justify-center gap-2 rounded-[8px] border text-[13px] font-medium transition-colors',
                      active
                        ? 'border-mark bg-mark-soft text-mark-strong'
                        : 'border-line-strong bg-surface text-ink-500 hover:text-ink-900',
                    )}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    <span>{opt.label}</span>
                  </button>
                )
              })}
            </div>
          </section>
        </TabsContent>

        <TabsContent value="integrations" className="mt-5">
          <GitHubAuthorizationCard />
        </TabsContent>
      </Tabs>
    </div>
  )
}
