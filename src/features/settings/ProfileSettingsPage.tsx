import { Upload } from 'lucide-react'
import { type ChangeEvent, type FormEvent, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { authApi, useMeQuery, useUpdateMeMutation } from '@/entities/auth'
import { uploadAvatarFlow } from '@/shared/api/avatarUpload'
import { getErrorMessage } from '@/shared/api/http'
import { Avatar, Button, Field, Input, Skeleton } from '@/shared/ui'

export function ProfileSettingsPage() {
  const { data: me, isLoading } = useMeQuery()
  const updateMe = useUpdateMeMutation()
  const fileRef = useRef<HTMLInputElement>(null)

  const [displayName, setDisplayName] = useState('')
  const [uploadingAvatar, setUploadingAvatar] = useState(false)

  useEffect(() => {
    if (me?.user.displayName) {
      setDisplayName(me.user.displayName)
    }
  }, [me?.user.displayName])

  async function handleSave(event: FormEvent) {
    event.preventDefault()
    if (!displayName.trim()) {
      toast.error('显示名称不能为空')
      return
    }
    try {
      await updateMe.mutateAsync({ displayName: displayName.trim() })
      toast.success('个人资料已保存')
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
      await updateMe.mutateAsync({ avatarUrl })
      toast.success('头像已更新')
    } catch (err) {
      toast.error(getErrorMessage(err, '头像上传失败'))
    } finally {
      setUploadingAvatar(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-[680px] px-6 py-8">
      <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-ink-900">个人设置</h1>
      <p className="mt-1 text-[13px] text-ink-500">管理你在 Qgents 工作台中的展示名称与头像。</p>

      {isLoading || !me ? (
        <div className="mt-6 space-y-4">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : (
        <div className="mt-6 rounded-[10px] border border-line bg-surface p-6">
          <div className="flex items-center gap-4 border-b border-line pb-5">
            <Avatar name={me.user.displayName} src={me.user.avatarUrl} size="lg" />
            <div>
              <p className="text-[14px] font-medium text-ink-900">{me.user.displayName}</p>
              <p className="text-[12px] text-ink-400">{me.user.email}</p>
            </div>
            <div className="ml-auto">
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

          <form onSubmit={handleSave} className="mt-5 max-w-[400px] space-y-4">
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
              <Input id="profile-email" value={me.user.email} disabled />
            </Field>

            <Button type="submit" variant="primary" disabled={updateMe.isPending}>
              {updateMe.isPending ? '保存中…' : '保存资料'}
            </Button>
          </form>
        </div>
      )}
    </div>
  )
}
